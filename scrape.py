#!/usr/bin/env python3
"""
Download the SAT Educator Question Bank into a local SQLite database.

Only non-active ("Exclude Active Questions") items are kept: the bank's own
lookup endpoint publishes the list of live/active item ids, and anything in
that list is skipped.

Safe to re-run -- questions already stored are not re-fetched, and your
practice history lives in separate tables that this script never touches.
"""

import html
import json
import re
import sqlite3
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

API = "https://qbank-api.collegeboard.org/msreportingquestionbank-prod/questionbank"
LOOKUP_URL = f"{API}/lookup"
LIST_URL = f"{API}/digital/get-questions"
DETAIL_URL = f"{API}/digital/get-question"

DB_PATH = Path(__file__).parent / "sat.db"

SAT_EVENT_ID = 99
SECTIONS = {
    "rw": {"test": 1, "domains": "INI,CAS,EOI,SEC", "live_key": "readingLiveItems"},
    "math": {"test": 2, "domains": "H,P,Q,S", "live_key": "mathLiveItems"},
}


def post(url, payload, retries=4):
    body = json.dumps(payload).encode()
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                url, data=body, headers={"Content-Type": "application/json"}
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.load(resp)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            if attempt == retries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
            last = exc
    raise last


def get(url):
    with urllib.request.urlopen(url, timeout=30) as resp:
        return json.load(resp)


def init_db(conn):
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS questions (
            id           TEXT PRIMARY KEY,   -- external_id, or ibn for legacy items
            is_legacy    INTEGER NOT NULL,
            section      TEXT NOT NULL,      -- 'rw' | 'math'
            domain_cd    TEXT NOT NULL,
            domain       TEXT NOT NULL,
            skill_cd     TEXT,
            skill        TEXT,
            difficulty   TEXT NOT NULL,      -- 'E' | 'M' | 'H'
            score_band   INTEGER,
            qtype        TEXT NOT NULL,      -- 'mcq' | 'spr'
            stimulus     TEXT,               -- passage / shared context (R&W)
            stem         TEXT,               -- the question itself
            choices      TEXT,               -- JSON [{"letter","html"}]
            correct      TEXT,               -- JSON list of accepted answers
            rationale    TEXT,
            raw          TEXT,               -- original API payload
            -- 0 when the item cannot be auto-graded (a handful of legacy
            -- questions state their answer only as an image); excluded from practice.
            usable       INTEGER NOT NULL DEFAULT 1
        );

        CREATE INDEX IF NOT EXISTS idx_q_filter
            ON questions(section, domain_cd, difficulty);

        -- practice history; never rewritten by the scraper
        CREATE TABLE IF NOT EXISTS attempts (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            question_id  TEXT NOT NULL,
            session_id   INTEGER,
            answered_at  INTEGER NOT NULL,
            answer       TEXT,
            is_correct   INTEGER NOT NULL,
            seconds      INTEGER,
            FOREIGN KEY (question_id) REFERENCES questions(id)
        );

        CREATE INDEX IF NOT EXISTS idx_attempts_q ON attempts(question_id);

        CREATE TABLE IF NOT EXISTS sessions (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            started_at   INTEGER NOT NULL,
            ended_at     INTEGER,
            section      TEXT,
            domain_cd    TEXT,
            difficulty   TEXT,
            planned      INTEGER
        );

        CREATE TABLE IF NOT EXISTS marks (
            question_id  TEXT PRIMARY KEY,
            marked_at    INTEGER NOT NULL
        );
        """
    )
    # migration for databases created before `usable` existed
    cols = {r[1] for r in conn.execute("PRAGMA table_info(questions)")}
    if "usable" not in cols:
        conn.execute(
            "ALTER TABLE questions ADD COLUMN usable INTEGER NOT NULL DEFAULT 1"
        )
    # when College Board added the question (epoch ms, from the bank listing);
    # the app uses it to keep the newest batch in its own NEW section
    if "created" not in cols:
        conn.execute("ALTER TABLE questions ADD COLUMN created INTEGER")
    conn.commit()


def store(conn, meta, detail, parsed):
    conn.execute(
        """INSERT OR REPLACE INTO questions
           (id, is_legacy, section, domain_cd, domain, skill_cd, skill,
            difficulty, score_band, qtype, stimulus, stem, choices,
            correct, rationale, raw, usable, created)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            meta["_id"],
            int(meta["_legacy"]),
            meta["_section"],
            meta.get("primary_class_cd") or "",
            meta.get("primary_class_cd_desc") or "",
            meta.get("skill_cd"),
            meta.get("skill_desc"),
            meta.get("difficulty") or "M",
            meta.get("score_band_range_cd"),
            parsed["qtype"],
            parsed["stimulus"],
            parsed["stem"],
            json.dumps(parsed["choices"]),
            json.dumps(parsed["correct"]),
            parsed["rationale"],
            json.dumps(detail),
            int(bool(parsed["correct"]) and bool(parsed["stem"])),
            meta.get("createDate"),
        ),
    )


def rebuild(conn):
    """Re-derive every stored question from its saved raw payload."""
    rows = conn.execute(
        """SELECT id, is_legacy, section, domain_cd, domain, skill_cd, skill,
                  difficulty, score_band, raw, created FROM questions"""
    ).fetchall()
    print(f"re-parsing {len(rows)} stored questions ...")
    for row in rows:
        meta = {
            "_id": row[0],
            "_legacy": bool(row[1]),
            "_section": row[2],
            "primary_class_cd": row[3],
            "primary_class_cd_desc": row[4],
            "skill_cd": row[5],
            "skill_desc": row[6],
            "difficulty": row[7],
            "score_band_range_cd": row[8],
            "createDate": row[10],
        }
        detail = json.loads(row[9])
        parsed = (parse_legacy if meta["_legacy"] else parse_modern)(meta, detail)
        store(conn, meta, detail, parsed)
    conn.commit()
    summary(conn)


def parse_modern(meta, d):
    """Current-format item: separate stimulus / stem / answerOptions."""
    qtype = (d.get("type") or "mcq").lower()
    choices = []
    for i, opt in enumerate(d.get("answerOptions") or []):
        choices.append({"letter": chr(65 + i), "html": opt.get("content", "")})

    correct = d.get("correct_answer") or d.get("keys") or []
    if isinstance(correct, str):
        correct = [correct]
    correct = [str(c).strip() for c in correct]

    return {
        "qtype": "spr" if qtype == "spr" else "mcq",
        "stimulus": d.get("stimulus") or "",
        "stem": d.get("stem") or "",
        "choices": choices,
        "correct": correct,
        "rationale": d.get("rationale") or "",
    }


def strip_tags(markup):
    text = re.sub(r"<[^>]+>", "", markup or "")
    return html.unescape(text).replace("\xa0", " ").strip()


# Some legacy items omit the machine-readable answer entirely and only state it
# in the rationale prose ("The correct answer is 2.6." / "Choice C is correct.").
SPR_IN_RATIONALE = re.compile(r"correct answer is[:\s]*(.{0,80})", re.I)
MCQ_IN_RATIONALE = re.compile(r"choice\s+([A-D])\s+is\s+(?:correct|the best answer)", re.I)
MCQ_IN_RATIONALE_LOOSE = re.compile(r"choice\s+([A-D])\s+is", re.I)


def answer_from_rationale(rationale, is_mcq):
    text = strip_tags(rationale)
    if is_mcq:
        match = MCQ_IN_RATIONALE.search(text) or MCQ_IN_RATIONALE_LOOSE.search(text)
        return [match.group(1).upper()] if match else []

    match = SPR_IN_RATIONALE.search(text)
    if not match:
        return []
    # Trim the sentence down to just the value; the answer may be given with
    # equivalent forms ("1/2 or 0.5"), all of which we accept.
    tail = re.split(r"\.\s|,\s|;|\s\(", match.group(1))[0]
    values = [part.strip().rstrip(".").strip() for part in re.split(r"\sor\s", tail)]
    return [v for v in values if v]


def parse_legacy(meta, d):
    """Older book-linked item: figure in `body`, question in `prompt`."""
    ans = d.get("answer") or {}
    raw_choices = ans.get("choices") or {}
    choices = [
        {"letter": key.upper(), "html": (raw_choices[key] or {}).get("body", "")}
        for key in sorted(raw_choices)
    ]

    qtype = "mcq" if choices else "spr"
    correct_choice = ans.get("correct_choice")
    correct = []
    if correct_choice:
        if qtype == "mcq":
            correct = [str(correct_choice).upper()]
        else:
            correct = [
                p.strip()
                for p in str(correct_choice).replace(";", ",").split(",")
                if p.strip()
            ]
    if not correct:
        correct = answer_from_rationale(ans.get("rationale"), qtype == "mcq")

    body, prompt = d.get("body") or "", d.get("prompt") or ""
    return {
        "qtype": qtype,
        # `body` holds the figure / shared setup, `prompt` the question itself;
        # when only one is present it becomes the stem.
        "stimulus": body if prompt else "",
        "stem": prompt or body,
        "choices": choices,
        "correct": correct,
        "rationale": ans.get("rationale") or "",
    }


def main():
    conn = sqlite3.connect(DB_PATH)
    init_db(conn)

    if "--rebuild" in sys.argv:
        return rebuild(conn)

    have = {r[0] for r in conn.execute("SELECT id FROM questions")}

    # Used by the double-click starters: skip the network entirely once a
    # download has finished, but pick it back up if an earlier one was cut off.
    if "--if-needed" in sys.argv and download_finished(conn):
        return 0

    print(f"database: {DB_PATH}")
    print(f"already stored: {len(have)} questions\n")

    print("fetching live-item lists ...")
    lookup = get(LOOKUP_URL)

    targets = []
    for section, cfg in SECTIONS.items():
        live = set(lookup.get(cfg["live_key"]) or [])
        listing = post(
            LIST_URL,
            {
                "asmtEventId": SAT_EVENT_ID,
                "test": cfg["test"],
                "domain": cfg["domains"],
            },
        )
        kept = []
        for meta in listing:
            ext, ibn = meta.get("external_id"), meta.get("ibn")
            if ext and ext in live:
                continue  # active question -- excluded
            qid = ext or ibn
            if not qid:
                continue
            meta["_id"] = qid
            meta["_legacy"] = not ext
            meta["_section"] = section
            kept.append(meta)
        print(
            f"  {section:4}: {len(listing)} listed, {len(listing) - len(kept)} active excluded, "
            f"{len(kept)} to keep"
        )
        targets.extend(kept)

    backfill_created(conn, targets)

    todo = [m for m in targets if m["_id"] not in have]
    print(f"\n{len(todo)} questions to download\n")
    if not todo:
        print("nothing to do.")
        mark_finished(conn)
        summary(conn)
        return 0

    failures = []
    done = 0

    def fetch(meta):
        try:
            return meta, post(DETAIL_URL, {"external_id": meta["_id"]})
        except Exception as exc:  # noqa: BLE001 - recorded and reported below
            return meta, exc

    with ThreadPoolExecutor(max_workers=8) as pool:
        for meta, result in pool.map(fetch, todo):
            done += 1
            if isinstance(result, Exception):
                failures.append((meta["_id"], repr(result)))
            else:
                parsed = (parse_legacy if meta["_legacy"] else parse_modern)(meta, result)
                store(conn, meta, result, parsed)
            if done % 50 == 0:
                conn.commit()
                print(f"  {done}/{len(todo)} ...", flush=True)

    conn.commit()
    print(f"  {done}/{len(todo)} done")

    if failures:
        print(f"\n{len(failures)} failed:")
        for qid, err in failures[:15]:
            print(f"  {qid}: {err}")
    else:
        mark_finished(conn)

    summary(conn)
    return 1 if failures else 0


def backfill_created(conn, metas):
    """Fill in `created` for questions stored before that column existed."""
    conn.executemany(
        "UPDATE questions SET created = ? WHERE id = ? AND created IS NULL",
        [(m.get("createDate"), m["_id"]) for m in metas if m.get("createDate")],
    )
    conn.commit()


def download_finished(conn):
    conn.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)")
    return conn.execute(
        "SELECT 1 FROM meta WHERE key = 'download_finished_at'"
    ).fetchone() is not None


def mark_finished(conn):
    conn.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)")
    conn.execute(
        "INSERT OR REPLACE INTO meta (key, value) VALUES ('download_finished_at', ?)",
        (str(int(time.time())),),
    )
    conn.commit()


def summary(conn):
    print("\n--- stored ---")
    rows = conn.execute(
        """SELECT section, domain, difficulty, COUNT(*)
           FROM questions GROUP BY section, domain, difficulty
           ORDER BY section, domain, difficulty"""
    ).fetchall()
    for section, domain, diff, n in rows:
        print(f"  {section:4} {domain:38} {diff}  {n:4}")
    total = conn.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
    bad = conn.execute("SELECT COUNT(*) FROM questions WHERE usable = 0").fetchone()[0]
    print(f"\n  total: {total}   practicable: {total - bad}   ungradable: {bad}")


if __name__ == "__main__":
    sys.exit(main())
