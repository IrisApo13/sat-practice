#!/usr/bin/env python3
"""
Local practice server for the SAT question bank.

    python3 server.py        # then open http://localhost:8712

Standard library only. All state lives in sat.db next to this file.
"""

import json
import mimetypes
import re
import sqlite3
import sys
import time
import webbrowser
from fractions import Fraction
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).parent
DB_PATH = ROOT / "sat.db"
WEB = ROOT / "web"
PORT = 8712

# Windows reads these from the registry, where .js is sometimes text/plain.
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("text/html", ".html")

SECTION_NAMES = {"rw": "Reading and Writing", "math": "Math"}
DIFFICULTY_NAMES = {"E": "Easy", "M": "Medium", "H": "Hard"}
# Domain order as it appears on the real test.
# Which kind of figure an R&W passage carries. Graphs are drawn as inline SVG,
# tables as HTML <table>; no R&W passage in the bank has both.
FIGURE_SQL = {
    "graph": "stimulus LIKE '%<svg%'",
    "table": "stimulus LIKE '%<table%' AND stimulus NOT LIKE '%<svg%'",
    "any": "(stimulus LIKE '%<svg%' OR stimulus LIKE '%<table%')",
}
# The newest batch College Board released gets its own NEW section, kept apart
# from the regular sections. Questions dated on or after NEW_BATCH_SINCE (local
# time) belong to it. Set NEW_BATCH_LABEL to None to fold it back in.
NEW_BATCH_LABEL = "November 2026"
NEW_BATCH_SINCE = int(time.mktime((2026, 11, 1, 0, 0, 0, 0, 0, -1)) * 1000)
BATCH_SQL = {
    "new": f"created >= {NEW_BATCH_SINCE}",
    "old": f"(created IS NULL OR created < {NEW_BATCH_SINCE})",
}


def batch_of(created):
    if NEW_BATCH_LABEL and created is not None and created >= NEW_BATCH_SINCE:
        return "new"
    return "old"


DOMAIN_ORDER = {
    "rw": ["INI", "CAS", "EOI", "SEC"],
    "math": ["H", "P", "Q", "S"],
}


def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


# --------------------------------------------------------------------------
# answer checking
# --------------------------------------------------------------------------

def to_number(text):
    """Parse an SPR response into a Fraction, or None if it isn't numeric."""
    s = (text or "").strip().replace(" ", "").replace(",", "")
    s = s.replace("−", "-")  # unicode minus
    if not s:
        return None
    s = s.rstrip("%") if s.endswith("%") else s
    try:
        if "/" in s:
            return Fraction(s)
        return Fraction(s)
    except (ValueError, ZeroDivisionError):
        return None


def spr_matches(given, accepted):
    """
    Grade a student-produced response.

    Compares numerically so equivalent forms all count -- 1/2, 0.5 and .5 are
    the same answer. Falls back to text comparison for non-numeric answers.
    """
    given_num = to_number(given)
    for want in accepted:
        want_num = to_number(want)
        if given_num is not None and want_num is not None:
            if given_num == want_num:
                return True
            # The real test accepts any value rounded or truncated to at least
            # three significant digits when the answer is a repeating decimal.
            if want_num != 0 and abs(float(given_num) - float(want_num)) < 1e-9:
                return True
            if want_num.denominator != 1:
                truncated = float(str(float(want_num))[:6])
                if abs(float(given_num) - truncated) < 5e-4:
                    return True
        elif _norm_text(given) == _norm_text(want):
            return True
    return False


def _norm_text(s):
    return re.sub(r"[\s,]+", "", (s or "").strip().lower())


def grade(question, answer):
    accepted = json.loads(question["correct"])
    if question["qtype"] == "mcq":
        return (answer or "").strip().upper() in {a.upper() for a in accepted}
    return spr_matches(answer, accepted)


# --------------------------------------------------------------------------
# queries
# --------------------------------------------------------------------------

def progress_map(conn):
    """question_id -> (attempts, last_correct, last_time) for everything tried."""
    rows = conn.execute(
        """SELECT question_id,
                  COUNT(*)                                   AS n,
                  MAX(answered_at)                           AS last_at,
                  (SELECT is_correct FROM attempts a2
                    WHERE a2.question_id = a.question_id
                 ORDER BY answered_at DESC LIMIT 1)          AS last_correct
             FROM attempts a
         GROUP BY question_id"""
    ).fetchall()
    return {r["question_id"]: r for r in rows}


def catalog(conn):
    """Every section/domain/difficulty bucket with counts and your progress."""
    seen = progress_map(conn)
    rows = conn.execute(
        """SELECT id, section, domain_cd, domain, difficulty, created
             FROM questions WHERE usable = 1"""
    ).fetchall()

    buckets = {}
    for r in rows:
        batch = batch_of(r["created"])
        key = (batch, r["section"], r["domain_cd"], r["difficulty"])
        b = buckets.setdefault(
            key,
            {
                "batch": batch,
                "section": r["section"],
                "domain_cd": r["domain_cd"],
                "domain": r["domain"],
                "difficulty": r["difficulty"],
                "total": 0,
                "attempted": 0,
                "correct": 0,
                "wrong": 0,
            },
        )
        b["total"] += 1
        p = seen.get(r["id"])
        if p:
            b["attempted"] += 1
            if p["last_correct"]:
                b["correct"] += 1
            else:
                b["wrong"] += 1

    figures = {"old": {}, "new": {}}
    for kind in ("graph", "table", "any"):
        for r in conn.execute(
            f"SELECT id, created FROM questions WHERE usable = 1 AND section = 'rw' AND {FIGURE_SQL[kind]}"
        ):
            f = figures[batch_of(r[1])].setdefault(kind, {"total": 0, "wrong": 0})
            f["total"] += 1
            if r[0] in seen and not seen[r[0]]["last_correct"]:
                f["wrong"] += 1
    for batch in figures.values():
        for kind in ("graph", "table", "any"):
            batch.setdefault(kind, {"total": 0, "wrong": 0})

    out = []
    for b in buckets.values():
        b["unseen"] = b["total"] - b["attempted"]
        out.append(b)
    out.sort(
        key=lambda b: (
            b["batch"],
            b["section"],
            DOMAIN_ORDER[b["section"]].index(b["domain_cd"]),
            "EMH".index(b["difficulty"]),
        )
    )
    return out, figures


def pick_questions(conn, section, domain_cd, difficulty, mode, limit, figure=None,
                   batch="old"):
    where = ["usable = 1", "section = ?"]
    args = [section]
    if NEW_BATCH_LABEL:
        where.append(BATCH_SQL[batch])
    if domain_cd and domain_cd != "all":
        where.append("domain_cd = ?")
        args.append(domain_cd)
    if difficulty and difficulty != "all":
        where.append("difficulty = ?")
        args.append(difficulty)
    if figure in FIGURE_SQL:
        where.append(FIGURE_SQL[figure])

    rows = conn.execute(
        f"SELECT * FROM questions WHERE {' AND '.join(where)}", args
    ).fetchall()
    seen = progress_map(conn)

    def bucket(r):
        p = seen.get(r["id"])
        if not p:
            return 0                      # never attempted
        return 1 if not p["last_correct"] else 2  # missed, then already correct

    if mode == "new":
        rows = [r for r in rows if bucket(r) == 0]
    elif mode == "wrong":
        rows = [r for r in rows if bucket(r) == 1]

    # Unseen first, then questions you missed, then the rest -- and within a
    # group, whatever you have not looked at in the longest time.
    import random

    random.shuffle(rows)
    rows.sort(key=lambda r: (bucket(r), seen.get(r["id"], {"last_at": 0})["last_at"]
                             if r["id"] in seen else 0))
    return rows[:limit]


def question_payload(r):
    return {
        "id": r["id"],
        "section": r["section"],
        "domain": r["domain"],
        "domain_cd": r["domain_cd"],
        "skill": r["skill"],
        "difficulty": r["difficulty"],
        "qtype": r["qtype"],
        "stimulus": r["stimulus"],
        "stem": r["stem"],
        "choices": json.loads(r["choices"]),
        "correct": json.loads(r["correct"]),
        "rationale": r["rationale"],
    }


# --------------------------------------------------------------------------
# http
# --------------------------------------------------------------------------

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass  # keep the console quiet

    # -- helpers ----------------------------------------------------------
    def send_json(self, obj, status=200):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if not length:
            return {}
        return json.loads(self.rfile.read(length) or b"{}")

    def send_file(self, path):
        if not path.is_file():
            self.send_error(404)
            return
        data = path.read_bytes()
        ctype = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    # -- routes -----------------------------------------------------------
    def do_GET(self):
        route = urlparse(self.path).path

        if route == "/api/catalog":
            with db() as conn:
                buckets, figures = catalog(conn)
                self.send_json(
                    {
                        "buckets": buckets,
                        "figures": figures,
                        "new_batch": NEW_BATCH_LABEL,
                        "sections": SECTION_NAMES,
                        "difficulties": DIFFICULTY_NAMES,
                    }
                )
            return

        if route == "/api/stats":
            with db() as conn:
                self.send_json(self.build_stats(conn))
            return

        if route == "/" or route == "":
            self.send_file(WEB / "index.html")
            return

        # static assets, restricted to the web directory
        target = (WEB / route.lstrip("/")).resolve()
        if not str(target).startswith(str(WEB.resolve())):
            self.send_error(403)
            return
        self.send_file(target)

    def do_POST(self):
        route = urlparse(self.path).path
        try:
            payload = self.read_json()
        except json.JSONDecodeError:
            self.send_json({"error": "bad json"}, 400)
            return

        if route == "/api/session":
            self.start_session(payload)
        elif route == "/api/answer":
            self.record_answer(payload)
        elif route == "/api/session/end":
            self.end_session(payload)
        elif route == "/api/session/discard":
            self.discard_session(payload)
        elif route == "/api/mark":
            self.toggle_mark(payload)
        elif route == "/api/reset":
            self.reset_history(payload)
        else:
            self.send_error(404)

    # -- handlers ---------------------------------------------------------
    def start_session(self, p):
        section = p.get("section")
        if section not in SECTION_NAMES:
            self.send_json({"error": "unknown section"}, 400)
            return
        limit = max(1, min(int(p.get("count") or 10), 60))
        batch = p.get("batch") or "old"
        if batch not in BATCH_SQL:
            self.send_json({"error": "unknown batch"}, 400)
            return
        figure = p.get("figure") if section == "rw" else None
        if figure is not None and figure not in FIGURE_SQL:
            self.send_json({"error": "unknown figure type"}, 400)
            return

        with db() as conn:
            rows = pick_questions(
                conn,
                section,
                p.get("domain_cd"),
                p.get("difficulty"),
                p.get("mode") or "all",
                limit,
                figure,
                batch,
            )
            if not rows:
                self.send_json({"error": "no questions match those filters"}, 404)
                return
            cur = conn.execute(
                """INSERT INTO sessions
                   (started_at, section, domain_cd, difficulty, planned, batch)
                   VALUES (?,?,?,?,?,?)""",
                (
                    int(time.time()),
                    section,
                    f"fig:{figure}:{p.get('mode') or 'all'}" if figure else p.get("domain_cd"),
                    p.get("difficulty"),
                    len(rows),
                    batch,
                ),
            )
            marks = {r[0] for r in conn.execute("SELECT question_id FROM marks")}
            conn.commit()
            self.send_json(
                {
                    "session_id": cur.lastrowid,
                    "questions": [question_payload(r) for r in rows],
                    "marked": sorted(marks),
                }
            )

    def record_answer(self, p):
        qid, answer = p.get("question_id"), p.get("answer")
        with db() as conn:
            row = conn.execute(
                "SELECT * FROM questions WHERE id = ?", (qid,)
            ).fetchone()
            if not row:
                self.send_json({"error": "unknown question"}, 404)
                return
            is_correct = grade(row, answer)
            conn.execute(
                """INSERT INTO attempts
                   (question_id, session_id, answered_at, answer, is_correct, seconds)
                   VALUES (?,?,?,?,?,?)""",
                (
                    qid,
                    p.get("session_id"),
                    int(time.time()),
                    answer,
                    int(is_correct),
                    int(p.get("seconds") or 0),
                ),
            )
            conn.commit()
        self.send_json({"correct": is_correct})

    def end_session(self, p):
        with db() as conn:
            conn.execute(
                "UPDATE sessions SET ended_at = ? WHERE id = ?",
                (int(time.time()), p.get("session_id")),
            )
            conn.commit()
        self.send_json({"ok": True})

    def discard_session(self, p):
        """Drop a set that was exited without grading. Only removes the session
        if no answers were recorded against it, so graded history is safe."""
        with db() as conn:
            conn.execute(
                """DELETE FROM sessions WHERE id = ? AND NOT EXISTS
                   (SELECT 1 FROM attempts WHERE session_id = sessions.id)""",
                (p.get("session_id"),),
            )
            conn.commit()
        self.send_json({"ok": True})

    def toggle_mark(self, p):
        qid = p.get("question_id")
        with db() as conn:
            existing = conn.execute(
                "SELECT 1 FROM marks WHERE question_id = ?", (qid,)
            ).fetchone()
            if existing:
                conn.execute("DELETE FROM marks WHERE question_id = ?", (qid,))
                marked = False
            else:
                conn.execute(
                    "INSERT INTO marks (question_id, marked_at) VALUES (?,?)",
                    (qid, int(time.time())),
                )
                marked = True
            conn.commit()
        self.send_json({"marked": marked})

    def reset_history(self, p):
        scope = p.get("scope")
        with db() as conn:
            if scope == "all":
                conn.execute("DELETE FROM attempts")
                conn.execute("DELETE FROM sessions")
                conn.execute("DELETE FROM marks")
            elif scope == "section" and p.get("section"):
                conn.execute(
                    """DELETE FROM attempts WHERE question_id IN
                       (SELECT id FROM questions WHERE section = ?)""",
                    (p["section"],),
                )
            else:
                self.send_json({"error": "bad scope"}, 400)
                return
            conn.commit()
        self.send_json({"ok": True})

    def build_stats(self, conn):
        skills = conn.execute(
            """SELECT q.section, q.domain, q.skill, q.difficulty,
                      COUNT(DISTINCT q.id)                                AS total,
                      COUNT(DISTINCT a.question_id)                       AS attempted,
                      SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END)   AS right_n,
                      COUNT(a.id)                                         AS tries
                 FROM questions q
            LEFT JOIN attempts a ON a.question_id = q.id
                WHERE q.usable = 1
             GROUP BY q.section, q.domain, q.skill
             ORDER BY q.section, q.domain, q.skill"""
        ).fetchall()

        recent = conn.execute(
            """SELECT s.id, s.started_at, s.section, s.domain_cd, s.difficulty, s.batch,
                      COUNT(a.id)                                       AS answered,
                      SUM(CASE WHEN a.is_correct = 1 THEN 1 ELSE 0 END) AS right_n
                 FROM sessions s
            LEFT JOIN attempts a ON a.session_id = s.id
             GROUP BY s.id HAVING answered > 0
             ORDER BY s.started_at DESC LIMIT 15"""
        ).fetchall()

        totals = conn.execute(
            """SELECT COUNT(*) AS tries,
                      SUM(is_correct) AS right_n,
                      COUNT(DISTINCT question_id) AS unique_q,
                      SUM(seconds) AS secs FROM attempts"""
        ).fetchone()

        pool = conn.execute(
            "SELECT COUNT(*) FROM questions WHERE usable = 1"
        ).fetchone()[0]

        return {
            "skills": [dict(r) for r in skills],
            "recent": [dict(r) for r in recent],
            "totals": dict(totals),
            "pool": pool,
        }


def migrate(conn):
    """Bring databases from older versions up to date."""
    qcols = {r[1] for r in conn.execute("PRAGMA table_info(questions)")}
    if "created" not in qcols:
        conn.execute("ALTER TABLE questions ADD COLUMN created INTEGER")
    scols = {r[1] for r in conn.execute("PRAGMA table_info(sessions)")}
    if "batch" not in scols:
        conn.execute("ALTER TABLE sessions ADD COLUMN batch TEXT")
    conn.commit()


def main():
    if not DB_PATH.exists():
        sys.exit("sat.db not found -- run `python3 scrape.py` first.")
    with db() as conn:
        migrate(conn)

    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    url = f"http://localhost:{PORT}"
    with db() as conn:
        n = conn.execute("SELECT COUNT(*) FROM questions WHERE usable=1").fetchone()[0]
    print(f"SAT practice  --  {n} questions loaded")
    print(f"open {url}   (ctrl-c to stop)")
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped.")


if __name__ == "__main__":
    main()
