/* ------------------------------------------------------------------
   SAT practice -- front end
   ------------------------------------------------------------------ */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const SKILLS = {
  INI: ["Central Ideas and Details", "Command of Evidence", "Inferences"],
  CAS: ["Words in Context", "Text Structure and Purpose", "Cross-Text Connections"],
  EOI: ["Rhetorical Synthesis", "Transitions"],
  SEC: ["Boundaries", "Form, Structure, and Sense"],
  H: ["Linear equations", "Linear functions", "Systems of equations", "Linear inequalities"],
  P: ["Equivalent expressions", "Nonlinear equations", "Nonlinear functions"],
  Q: ["Ratios, rates, and units", "Percentages", "One- and two-variable data",
      "Probability", "Inference from samples", "Evaluating statistical claims"],
  S: ["Area and volume", "Lines, angles, and triangles",
      "Right triangles and trigonometry", "Circles"],
};

const DIFF_NAME = { E: "Easy", M: "Medium", H: "Hard", all: "Mixed" };

const state = {
  catalog: null,
  section: null,
  domain: null,
  difficulty: null,
  figure: null,      // "graph" | "table" when practising figure questions
  scope: "old",      // "new" inside the NEW questions card, else "old"
  session: null,     // { id, questions, answers, struck, marked, times }
  index: 0,
  questionEnteredAt: 0,
  crossout: false,
  timerId: null,
  startedAt: 0,
  timerHidden: false,
};

/* ================================ api ================================ */

async function api(path, body) {
  const opts = body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : {};
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `request failed (${res.status})`);
  return data;
}

/* ============================ setup screens ============================ */

function showScreen(name) {
  $("#setup").classList.toggle("hidden", name !== "setup");
  $("#test").classList.toggle("hidden", name !== "test");
  $("#results").classList.toggle("hidden", name !== "results");
}

function showStep(step) {
  ["section", "new", "domain", "difficulty", "figures", "stats"].forEach((s) =>
    $(`#step-${s}`).classList.toggle("hidden", s !== step)
  );
  showScreen("setup");
  window.scrollTo(0, 0);
}

function bucketsFor(section, domain, scope = state.scope) {
  return state.catalog.buckets.filter(
    (b) => b.batch === scope && b.section === section && (!domain || b.domain_cd === domain)
  );
}

const scopePrefix = () => (state.scope === "new" ? "NEW · " : "");

function sum(list, key) {
  return list.reduce((acc, b) => acc + b[key], 0);
}

function progressBar(list) {
  const total = sum(list, "total") || 1;
  const ok = (sum(list, "correct") / total) * 100;
  const no = (sum(list, "wrong") / total) * 100;
  return `<div class="bar"><span class="ok" style="width:${ok}%"></span><span class="no" style="width:${no}%"></span></div>`;
}

async function loadCatalog() {
  state.catalog = await api("/api/catalog");
  for (const section of ["rw", "math"]) {
    for (const scope of ["old", "new"]) {
      const list = bucketsFor(section, null, scope);
      const id = scope === "new" ? `#new-${section}-sub` : `#${section}-sub`;
      $(id).textContent = `${sum(list, "total")} questions · ${sum(list, "attempted")} attempted`;
    }
  }
  const fresh = state.catalog.buckets.filter((b) => b.batch === "new");
  const label = state.catalog.new_batch;
  $("#new-card").classList.toggle("hidden", !label || !fresh.length);
  $("#new-sub").textContent =
    `${label} batch · ${sum(fresh, "total")} questions · ${sum(fresh, "attempted")} attempted`;
  $("#new-lede").textContent =
    `The ${label} batch of questions College Board added to the question bank. ` +
    `They're kept here, out of the regular sections, so you can tell them apart.`;
}

function renderDomains() {
  const section = state.section;
  $("#domain-title").textContent =
    `${scopePrefix()}${state.catalog.sections[section]} — choose a content domain`;

  const domains = [];
  for (const b of bucketsFor(section)) {
    if (!domains.find((d) => d.cd === b.domain_cd))
      domains.push({ cd: b.domain_cd, name: b.domain });
  }

  const cards = domains.map((d) => {
    const list = bucketsFor(section, d.cd);
    const total = sum(list, "total");
    const attempted = sum(list, "attempted");
    const correct = sum(list, "correct");
    const acc = attempted ? Math.round((correct / attempted) * 100) : null;
    return `
      <button class="pick" data-domain="${d.cd}">
        <span class="pick-name">${d.name}</span>
        <span class="pick-skills">${(SKILLS[d.cd] || []).join(" · ")}</span>
        ${progressBar(list)}
        <span class="pick-meta">
          <span>${attempted} of ${total} attempted</span>
          <span>${acc === null ? "—" : acc + "% correct"}</span>
        </span>
      </button>`;
  });

  const all = bucketsFor(section);
  cards.push(`
    <button class="pick" data-domain="all">
      <span class="pick-name">All domains</span>
      <span class="pick-skills">Mix questions from every domain in this section</span>
      ${progressBar(all)}
      <span class="pick-meta">
        <span>${sum(all, "attempted")} of ${sum(all, "total")} attempted</span>
        <span>${sum(all, "attempted") ? Math.round((sum(all, "correct") / sum(all, "attempted")) * 100) + "% correct" : "—"}</span>
      </span>
    </button>`);

  if (section === "rw") {
    const { graph, table } = state.catalog.figures[state.scope];
    cards.push(`
      <button class="pick pick-figures" data-figures="1">
        <span class="pick-name">Graph and table questions</span>
        <span class="pick-skills">Practice every question with a graph or table, or only the ones you missed</span>
        <span class="pick-meta">
          <span>${graph.total} graphs · ${table.total} tables</span>
          <span>${graph.wrong + table.wrong} missed</span>
        </span>
      </button>`);
  }

  $("#domain-cards").innerHTML = cards.join("");
  const figCard = $("#domain-cards [data-figures]");
  if (figCard)
    figCard.addEventListener("click", () => {
      state.figure = null;
      renderFigures();
      showStep("figures");
    });
  $$("#domain-cards .pick[data-domain]").forEach((el) =>
    el.addEventListener("click", () => {
      state.figure = null;
      state.domain = el.dataset.domain;
      state.difficulty = null;
      renderDifficulties();
      showStep("difficulty");
    })
  );
}

function renderDifficulties() {
  const label =
    state.domain === "all"
      ? "All domains"
      : bucketsFor(state.section, state.domain)[0].domain;
  $("#difficulty-title").textContent = `${scopePrefix()}${label} — choose a difficulty`;

  const opts = ["E", "M", "H", "all"];
  $("#difficulty-cards").innerHTML = opts
    .map((d) => {
      const list = bucketsFor(state.section, state.domain === "all" ? null : state.domain)
        .filter((b) => d === "all" || b.difficulty === d);
      const total = sum(list, "total");
      const attempted = sum(list, "attempted");
      return `
        <button class="pick" data-diff="${d}">
          <span class="pick-name">${DIFF_NAME[d]}</span>
          ${progressBar(list)}
          <span class="pick-meta">
            <span>${total} questions</span>
            <span>${total - attempted} unseen</span>
          </span>
        </button>`;
    })
    .join("");

  $$("#difficulty-cards .pick").forEach((el) =>
    el.addEventListener("click", () => {
      $$("#difficulty-cards .pick").forEach((o) => o.classList.remove("selected"));
      el.classList.add("selected");
      state.difficulty = el.dataset.diff;
      $("#start-btn").disabled = false;
      updatePoolNote();
    })
  );
  $("#start-btn").disabled = true;
  updatePoolNote();
}

function updatePoolNote() {
  if (!state.difficulty) {
    $("#pool-note").textContent = "Pick a difficulty to continue.";
    return;
  }
  const list = bucketsFor(state.section, state.domain === "all" ? null : state.domain)
    .filter((b) => state.difficulty === "all" || b.difficulty === state.difficulty);
  const mode = $("#opt-mode").value;
  const available =
    mode === "new" ? sum(list, "unseen")
    : mode === "wrong" ? sum(list, "wrong")
    : sum(list, "total");
  const noun = mode === "new" ? "unseen" : mode === "wrong" ? "previously missed" : "available";
  $("#pool-note").textContent = `${available} ${noun} question${available === 1 ? "" : "s"} match this selection.`;
}

const FIGURE_NAME = { graph: "Graphs", table: "Tables" };

function renderFigures() {
  const figs = state.catalog.figures[state.scope];
  $("#figures-title").textContent = `${scopePrefix()}Graph and table questions`;
  const missedOnly = $("#fig-mode").value === "wrong";
  if (state.figure && missedOnly && !figs[state.figure].wrong) state.figure = null;
  $("#figure-cards").innerHTML = ["graph", "table"]
    .map((k) => `
      <button class="pick ${state.figure === k ? "selected" : ""}" data-fig="${k}"
              ${missedOnly && !figs[k].wrong ? "disabled" : ""}>
        <span class="pick-name">${FIGURE_NAME[k]}</span>
        <span class="pick-meta">
          <span>${figs[k].total} questions</span>
          <span>${figs[k].wrong} missed</span>
        </span>
      </button>`)
    .join("");
  $$("#figure-cards .pick").forEach((el) =>
    el.addEventListener("click", () => {
      state.figure = el.dataset.fig;
      renderFigures();
    })
  );
  $("#fig-start").disabled = !state.figure;
  if (!state.figure) {
    $("#fig-note").textContent =
      missedOnly && !figs.graph.wrong && !figs.table.wrong
        ? "Nothing to redo. You've answered every graph and table question correctly."
        : "Pick graphs or tables.";
    return;
  }
  const pool = missedOnly ? figs[state.figure].wrong : figs[state.figure].total;
  const n = Math.min(pool, parseInt($("#fig-count").value, 10));
  const what = FIGURE_NAME[state.figure].toLowerCase().replace(/s$/, "");
  $("#fig-note").textContent = missedOnly
    ? `${n} of your ${pool} missed ${what} question${pool === 1 ? "" : "s"}.`
    : `${n} of ${pool} ${what} questions.`;
}

// Sessions store "fig:<kind>:<mode>"; earlier ones were "fig:<kind>" (missed only).
function figureSetLabel(cd) {
  const [, kind, mode = "wrong"] = cd.split(":");
  const name = FIGURE_NAME[kind] || "Graphs and tables";
  return mode === "wrong" ? `Missed ${name.toLowerCase()}` : name;
}

/* ============================== session ============================== */

async function startSession() {
  const fig = Boolean(state.figure);
  const btn = fig ? $("#fig-start") : $("#start-btn");
  btn.disabled = true;
  btn.textContent = "Loading…";
  try {
    const data = await api("/api/session", fig
      ? {
          section: "rw",
          domain_cd: "all",
          difficulty: "all",
          figure: state.figure,
          batch: state.scope,
          mode: $("#fig-mode").value,
          count: parseInt($("#fig-count").value, 10),
        }
      : {
          section: state.section,
          domain_cd: state.domain,
          difficulty: state.difficulty,
          batch: state.scope,
          mode: $("#opt-mode").value,
          count: parseInt($("#opt-count").value, 10),
        });
    state.session = {
      id: data.session_id,
      questions: data.questions,
      answers: {},
      struck: {},
      marked: new Set(data.marked),
      markedAtStart: new Set(data.marked),
      times: {},
    };
    state.index = 0;
    state.crossout = false;
    state.startedAt = Date.now();
    startTimer();
    showScreen("test");
    renderQuestion();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Start";
  }
}

function currentQuestion() {
  return state.session.questions[state.index];
}

function startTimer() {
  clearInterval(state.timerId);
  state.timerId = setInterval(() => {
    if (state.timerHidden) return;
    const secs = Math.floor((Date.now() - state.startedAt) / 1000);
    const mm = String(Math.floor(secs / 60)).padStart(2, "0");
    const ss = String(secs % 60).padStart(2, "0");
    $("#tb-timer").textContent = `${mm}:${ss}`;
  }, 1000);
}

function stashTime() {
  const q = currentQuestion();
  if (!q) return;
  const spent = Math.round((Date.now() - state.questionEnteredAt) / 1000);
  state.session.times[q.id] = (state.session.times[q.id] || 0) + spent;
}

function renderQuestion() {
  const q = currentQuestion();
  const s = state.session;
  state.questionEnteredAt = Date.now();

  $("#tb-title").textContent =
    q.section === "rw" ? "Section 1: Reading and Writing" : "Section 2: Math";
  $("#tb-name").textContent = `${q.domain} · ${DIFF_NAME[q.difficulty]}`;

  // R&W shows the passage in a left pane; math is a single column.
  const hasStimulus = Boolean(q.stimulus && q.stimulus.trim());
  $("#tb-body").classList.toggle("single", !hasStimulus);
  $("#stimulus-content").innerHTML = hasStimulus ? q.stimulus : "";
  if (hasStimulus) $("#pane-stimulus").scrollTop = 0;
  $("#pane-question").scrollTop = 0;

  $("#q-num").textContent = state.index + 1;
  $("#q-stem").innerHTML = q.stem;

  const markBtn = $("#btn-mark");
  markBtn.classList.toggle("on", s.marked.has(q.id));
  markBtn.querySelector("span:last-child").textContent = s.marked.has(q.id)
    ? "Marked for Review"
    : "Mark for Review";

  const choicesEl = $("#q-choices");
  const sprEl = $("#q-spr");

  if (q.qtype === "spr") {
    choicesEl.innerHTML = "";
    choicesEl.classList.add("hidden");
    sprEl.classList.remove("hidden");
    const input = $("#spr-input");
    input.value = s.answers[q.id] || "";
    updateSprPreview();
    input.focus();
  } else {
    sprEl.classList.add("hidden");
    choicesEl.classList.remove("hidden");
    const struck = s.struck[q.id] || new Set();
    choicesEl.innerHTML = q.choices
      .map(
        (c) => `
      <div class="choice-row">
        <button class="choice ${s.answers[q.id] === c.letter ? "selected" : ""} ${struck.has(c.letter) ? "struck" : ""}"
                data-letter="${c.letter}">
          <span class="choice-letter">${c.letter}</span>
          <span class="choice-body">${c.html}</span>
        </button>
        <button class="strike-btn" data-strike="${c.letter}">
          ${struck.has(c.letter) ? "undo" : `<span class="letter">${c.letter}</span>`}
        </button>
      </div>`
      )
      .join("");

    choicesEl.querySelectorAll(".choice").forEach((el) =>
      el.addEventListener("click", () => selectAnswer(el.dataset.letter))
    );
    choicesEl.querySelectorAll(".strike-btn").forEach((el) =>
      el.addEventListener("click", () => toggleStrike(el.dataset.strike))
    );
  }

  $("#q-choices").classList.toggle("crossout-on", state.crossout);
  $("#btn-crossout").classList.toggle("on", state.crossout);

  $("#btn-back").disabled = state.index === 0;
  $("#btn-next").textContent =
    state.index === s.questions.length - 1 ? "Finish" : "Next";
  $("#nav-label").textContent = `Question ${state.index + 1} of ${s.questions.length}`;
  $("#nav-pop").classList.add("hidden");
  saveInProgress();
}

function selectAnswer(letter) {
  const q = currentQuestion();
  state.session.answers[q.id] = letter;
  renderQuestion();
}

function toggleStrike(letter) {
  const q = currentQuestion();
  const set = state.session.struck[q.id] || new Set();
  if (set.has(letter)) set.delete(letter);
  else {
    set.add(letter);
    if (state.session.answers[q.id] === letter) delete state.session.answers[q.id];
  }
  state.session.struck[q.id] = set;
  renderQuestion();
}

function updateSprPreview() {
  const val = $("#spr-input").value.trim();
  $("#spr-preview").textContent = `Answer preview: ${val || "—"}`;
}

function goTo(index) {
  const s = state.session;
  if (index < 0 || index >= s.questions.length) return;
  stashTime();
  state.index = index;
  renderQuestion();
}

function nextQuestion() {
  const s = state.session;
  if (state.index === s.questions.length - 1) finishSession();
  else goTo(state.index + 1);
}

/* Leave a set without grading it. Answers only reach the server when a set is
   graded, so throwing them away here leaves no attempts behind; this also
   undoes any Mark for Review toggles made during the set and drops the empty
   session row, so the set comes back exactly as it was. */
async function discardSession() {
  clearInProgress();
  const s = state.session;
  clearInterval(state.timerId);
  const changed = [...new Set([...s.marked, ...s.markedAtStart])].filter(
    (id) => s.marked.has(id) !== s.markedAtStart.has(id)
  );
  try {
    for (const id of changed) await api("/api/mark", { question_id: id });
    await api("/api/session/discard", { session_id: s.id });
  } catch (err) {
    console.warn("discard cleanup failed:", err);
  }
  state.session = null;
  await loadCatalog();
  if (state.figure) { renderFigures(); showStep("figures"); }
  else { renderDifficulties(); showStep("difficulty"); }
}

/* ========================= unfinished-set resume =========================
   An open set is mirrored into this browser's storage, so closing the tab (or
   the server restarting) doesn't lose it. Nothing is graded until the set is
   finished; Exit and Finish both clear the saved copy. */

const RESUME_KEY = "sat-practice:in-progress";

function saveInProgress() {
  const s = state.session;
  if (!s) return;
  const snapshot = {
    v: 1,
    context: { section: state.section, domain: state.domain,
               difficulty: state.difficulty, figure: state.figure, scope: state.scope },
    session: {
      id: s.id,
      questions: s.questions,
      answers: s.answers,
      struck: Object.fromEntries(Object.entries(s.struck).map(([k, v]) => [k, [...v]])),
      marked: [...s.marked],
      markedAtStart: [...s.markedAtStart],
      times: s.times,
    },
    index: state.index,
    elapsedMs: Date.now() - state.startedAt,
    savedAt: Date.now(),
  };
  try { localStorage.setItem(RESUME_KEY, JSON.stringify(snapshot)); } catch { /* storage unavailable */ }
}

function loadInProgress() {
  try {
    const snap = JSON.parse(localStorage.getItem(RESUME_KEY) || "null");
    return snap && snap.v === 1 && snap.session && snap.session.questions.length ? snap : null;
  } catch {
    return null;
  }
}

function clearInProgress() {
  try { localStorage.removeItem(RESUME_KEY); } catch { /* storage unavailable */ }
}

function restoreInProgress(snap) {
  Object.assign(state, { scope: "old" }, snap.context);
  const s = snap.session;
  state.session = {
    ...s,
    struck: Object.fromEntries(Object.entries(s.struck).map(([k, v]) => [k, new Set(v)])),
    marked: new Set(s.marked),
    markedAtStart: new Set(s.markedAtStart),
  };
  state.index = Math.min(snap.index, s.questions.length - 1);
  state.crossout = false;
  state.startedAt = Date.now() - snap.elapsedMs;
}

function renderResumeBanner() {
  const snap = loadInProgress();
  $("#resume-banner").classList.toggle("hidden", !snap);
  if (!snap) return;
  const { context: c, session: s } = snap;
  const answered = Object.values(s.answers).filter(Boolean).length;
  const name = (c.scope === "new" ? "NEW · " : "") + (c.figure
    ? FIGURE_NAME[c.figure]
    : `${state.catalog.sections[c.section]}`);
  const when = new Date(snap.savedAt).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
  $("#resume-detail").textContent =
    `${name}: ${answered} of ${s.questions.length} answered, on question ${snap.index + 1}. Last opened ${when}.`;
}

/* ============================== results ============================== */

async function finishSession() {
  stashTime();
  clearInProgress();
  const s = state.session;
  clearInterval(state.timerId);

  const graded = [];
  for (const q of s.questions) {
    const answer = s.answers[q.id] ?? "";
    const res = await api("/api/answer", {
      question_id: q.id,
      session_id: s.id,
      answer,
      seconds: s.times[q.id] || 0,
    });
    graded.push({ q, answer, correct: res.correct });
  }
  await api("/api/session/end", { session_id: s.id });

  renderResults(graded);
  await loadCatalog();
  showScreen("results");
}

function renderResults(graded) {
  const right = graded.filter((g) => g.correct).length;
  const omitted = graded.filter((g) => !g.answer).length;
  const total = graded.length;
  const elapsed = Math.round((Date.now() - state.startedAt) / 1000);
  const pace = total ? Math.round(elapsed / total) : 0;

  $("#results-summary").innerHTML = `
    <div class="score-card">
      <div>
        <div class="score-big">${right}/${total}</div>
        <div class="score-label">${Math.round((right / total) * 100)}% correct</div>
      </div>
      <div class="score-split">
        <div class="score-item"><div class="n">${total - right - omitted}</div><div class="score-label">missed</div></div>
        <div class="score-item"><div class="n">${omitted}</div><div class="score-label">skipped</div></div>
        <div class="score-item"><div class="n">${Math.floor(elapsed / 60)}m ${elapsed % 60}s</div><div class="score-label">total time</div></div>
        <div class="score-item"><div class="n">${pace}s</div><div class="score-label">per question</div></div>
      </div>
    </div>`;

  $("#results-list").innerHTML = graded
    .map((g, i) => {
      const verdict = g.correct ? "Correct" : g.answer ? "Incorrect" : "Skipped";
      const yours =
        g.q.qtype === "mcq"
          ? g.answer || "—"
          : g.answer || "—";
      return `
      <div class="rq ${g.correct ? "right" : "wrong"}">
        <div class="rq-head" data-toggle="${i}">
          <span class="rq-num">${i + 1}</span>
          <span class="rq-verdict">${verdict}</span>
          <span>Your answer: <strong>${escapeHtml(yours)}</strong> ·
                Correct: <strong>${escapeHtml(g.q.correct.join(" or "))}</strong></span>
          <span class="rq-tags">${g.q.skill || g.q.domain}<br>${DIFF_NAME[g.q.difficulty]}</span>
        </div>
        <div class="rq-body hidden" id="rq-body-${i}">
          ${g.q.stimulus ? `<h4>Passage</h4>${g.q.stimulus}` : ""}
          <h4>Question</h4>${g.q.stem}
          ${g.q.choices.length
            ? `<h4>Choices</h4><ul>${g.q.choices
                .map((c) => `<li><strong>${c.letter}.</strong> ${c.html}</li>`)
                .join("")}</ul>`
            : ""}
          <h4>Explanation</h4>${g.q.rationale || "<p>No explanation provided.</p>"}
        </div>
      </div>`;
    })
    .join("");

  $$("#results-list .rq-head").forEach((el) =>
    el.addEventListener("click", () =>
      $(`#rq-body-${el.dataset.toggle}`).classList.toggle("hidden")
    )
  );
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
  );
}

/* =============================== stats =============================== */

function accClass(pct) {
  if (pct === null) return "acc-none";
  if (pct >= 80) return "acc-good";
  if (pct >= 60) return "acc-mid";
  return "acc-bad";
}

async function renderStats() {
  const data = await api("/api/stats");
  const t = data.totals;
  const tries = t.tries || 0;
  const acc = tries ? Math.round((t.right_n / tries) * 100) : null;
  const mins = Math.round((t.secs || 0) / 60);

  let html = `
    <div class="score-card">
      <div>
        <div class="score-big">${acc === null ? "—" : acc + "%"}</div>
        <div class="score-label">overall accuracy</div>
      </div>
      <div class="score-split">
        <div class="score-item"><div class="n">${t.unique_q || 0}</div><div class="score-label">of ${data.pool} questions seen</div></div>
        <div class="score-item"><div class="n">${tries}</div><div class="score-label">total attempts</div></div>
        <div class="score-item"><div class="n">${mins}m</div><div class="score-label">time practiced</div></div>
      </div>
    </div>`;

  for (const section of ["rw", "math"]) {
    const rows = data.skills.filter((r) => r.section === section);
    if (!rows.length) continue;
    html += `<h3 class="sec-head">${section === "rw" ? "Reading and Writing" : "Math"}</h3>
      <table class="stat-table">
        <thead><tr>
          <th>Domain</th><th>Skill</th>
          <th class="num">Seen</th><th class="num">Attempts</th><th class="num">Accuracy</th>
        </tr></thead><tbody>`;
    for (const r of rows) {
      const pct = r.tries ? Math.round((r.right_n / r.tries) * 100) : null;
      html += `<tr>
        <td>${r.domain}</td>
        <td>${r.skill || "—"}</td>
        <td class="num">${r.attempted} / ${r.total}</td>
        <td class="num">${r.tries || 0}</td>
        <td class="num"><span class="acc-pill ${accClass(pct)}">${pct === null ? "—" : pct + "%"}</span></td>
      </tr>`;
    }
    html += `</tbody></table>`;
  }

  if (data.recent.length) {
    html += `<h3 class="sec-head">Recent sessions</h3><table class="stat-table">
      <thead><tr><th>When</th><th>Set</th><th class="num">Score</th></tr></thead><tbody>`;
    for (const s of data.recent) {
      const when = new Date(s.started_at * 1000).toLocaleString(undefined, {
        month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
      });
      const pct = s.answered ? Math.round((s.right_n / s.answered) * 100) : 0;
      html += `<tr>
        <td>${when}</td>
        <td>${s.batch === "new" ? "NEW · " : ""}${s.section === "rw" ? "R&amp;W" : "Math"} · ${s.domain_cd && s.domain_cd.startsWith("fig:")
          ? figureSetLabel(s.domain_cd)
          : `${s.domain_cd === "all" ? "All domains" : s.domain_cd} · ${DIFF_NAME[s.difficulty] || "Mixed"}`}</td>
        <td class="num">${s.right_n}/${s.answered} <span class="acc-pill ${accClass(pct)}">${pct}%</span></td>
      </tr>`;
    }
    html += `</tbody></table>`;
  }

  html += `<div class="danger-zone">
      <button class="danger-btn" id="btn-reset">Reset all practice history</button>
    </div>`;

  $("#stats-body").innerHTML = html;
  $("#btn-reset").addEventListener("click", async () => {
    if (!confirm("Delete all attempts, sessions and marks? Questions stay downloaded.")) return;
    await api("/api/reset", { scope: "all" });
    await loadCatalog();
    renderStats();
  });
}

/* ============================== navigator ============================== */

function renderNavPop() {
  const s = state.session;
  $("#nav-pop-head").textContent = "Section — Question Navigator";
  $("#nav-grid").innerHTML = s.questions
    .map((q, i) => {
      const answered = s.answers[q.id] !== undefined && s.answers[q.id] !== "";
      return `<button class="nav-cell ${answered ? "answered" : ""} ${i === state.index ? "current" : ""}"
                data-idx="${i}">${i + 1}${s.marked.has(q.id) ? '<span class="cell-flag">&#9873;</span>' : ""}</button>`;
    })
    .join("");
  $$("#nav-grid .nav-cell").forEach((el) =>
    el.addEventListener("click", () => {
      goTo(parseInt(el.dataset.idx, 10));
    })
  );
}

/* =============================== modals =============================== */

function openModal(title, bodyHtml) {
  $("#modal-title").textContent = title;
  $("#modal-body").innerHTML = bodyHtml;
  $("#modal").classList.remove("hidden");
}

const DIRECTIONS = {
  rw: `<p>The questions in this section address a number of important reading and
       writing skills. Each question includes one or more passages, which may
       include a table or graph. Read each passage and question carefully, and
       then choose the best answer to the question based on the passage(s).</p>
       <p>All questions in this section are multiple-choice with four answer
       choices. Each question has a single best answer.</p>`,
  math: `<p>The questions in this section address a number of important math
       skills. Use of a calculator is permitted for all questions.</p>
       <p><strong>Notes:</strong></p>
       <ul>
         <li>All variables and expressions represent real numbers unless otherwise indicated.</li>
         <li>Figures provided are drawn to scale unless otherwise indicated.</li>
         <li>All figures lie in a plane unless otherwise indicated.</li>
         <li>The domain of a given function is the set of all real numbers for which
             the function is defined unless otherwise indicated.</li>
       </ul>
       <p>For student-produced response questions, if your answer is a repeating
       decimal, give the value rounded or truncated to at least the fourth digit.
       Fractions and decimals are both accepted.</p>`,
};

const REFERENCE = `
  <div class="ref-sheet">
    <figure><div>A = &pi;r&sup2;<br>C = 2&pi;r</div><figcaption>Circle</figcaption></figure>
    <figure><div>A = &#8467;w</div><figcaption>Rectangle</figcaption></figure>
    <figure><div>A = &frac12;bh</div><figcaption>Triangle</figcaption></figure>
    <figure><div>c&sup2; = a&sup2; + b&sup2;</div><figcaption>Right triangle</figcaption></figure>
    <figure><div>x, x&#8730;3, 2x<br>(30&deg;-60&deg;-90&deg;)</div><figcaption>Special right triangle</figcaption></figure>
    <figure><div>s, s, s&#8730;2<br>(45&deg;-45&deg;-90&deg;)</div><figcaption>Special right triangle</figcaption></figure>
    <figure><div>V = &#8467;wh</div><figcaption>Rectangular solid</figcaption></figure>
    <figure><div>V = &pi;r&sup2;h</div><figcaption>Cylinder</figcaption></figure>
    <figure><div>V = &frac43;&pi;r&sup3;</div><figcaption>Sphere</figcaption></figure>
    <figure><div>V = &#8531;&pi;r&sup2;h</div><figcaption>Cone</figcaption></figure>
    <figure><div>V = &#8531;&#8467;wh</div><figcaption>Pyramid</figcaption></figure>
  </div>
  <p style="margin-top:20px">The number of degrees of arc in a circle is 360.<br>
     The number of radians of arc in a circle is 2&pi;.<br>
     The sum of the measures in degrees of the angles of a triangle is 180.</p>`;

/* =============================== wiring =============================== */

function wire() {
  // setup navigation
  $$("[data-section]").forEach((el) =>
    el.addEventListener("click", () => {
      state.section = el.dataset.section;
      state.scope = el.dataset.scope || "old";
      renderDomains();
      showStep("domain");
    })
  );
  $$("[data-goto]").forEach((el) =>
    el.addEventListener("click", () => {
      const target = el.dataset.goto;
      if (target === "home") { state.scope = "old"; showStep("section"); renderResumeBanner(); }
      else if (target === "new") { state.scope = "new"; showStep("new"); }
      else if (target === "sections") {
        if (state.scope === "new") showStep("new");
        else { showStep("section"); renderResumeBanner(); }
      }
      else if (target === "domain") { renderDomains(); showStep("domain"); }
      else if (target === "stats") { showStep("stats"); renderStats(); }
    })
  );
  $("#opt-mode").addEventListener("change", updatePoolNote);
  $("#start-btn").addEventListener("click", startSession);
  $("#fig-start").addEventListener("click", startSession);

  // unfinished-set resume
  $("#resume-go").addEventListener("click", () => {
    const snap = loadInProgress();
    if (!snap) return renderResumeBanner();
    restoreInProgress(snap);
    startTimer();
    showScreen("test");
    renderQuestion();
  });
  $("#resume-discard").addEventListener("click", async () => {
    const snap = loadInProgress();
    if (!snap) return renderResumeBanner();
    if (!confirm("Discard this unfinished set? Nothing from it will be saved.")) return;
    restoreInProgress(snap);
    await discardSession();
    showStep("section");
    renderResumeBanner();
  });
  // capture time on the current question when the tab closes
  window.addEventListener("pagehide", () => {
    if (!state.session || $("#test").classList.contains("hidden")) return;
    stashTime();
    state.questionEnteredAt = Date.now();
    saveInProgress();
  });
  $("#fig-mode").addEventListener("change", renderFigures);
  $("#fig-count").addEventListener("change", renderFigures);

  // test controls
  $("#btn-next").addEventListener("click", nextQuestion);
  $("#btn-back").addEventListener("click", () => goTo(state.index - 1));
  $("#btn-nav").addEventListener("click", () => {
    const pop = $("#nav-pop");
    if (pop.classList.contains("hidden")) { renderNavPop(); pop.classList.remove("hidden"); }
    else pop.classList.add("hidden");
  });
  $("#btn-goreview").addEventListener("click", () => {
    if (confirm("End this set and see your results?")) finishSession();
  });
  $("#btn-mark").addEventListener("click", async () => {
    const q = currentQuestion();
    const res = await api("/api/mark", { question_id: q.id });
    if (res.marked) state.session.marked.add(q.id);
    else state.session.marked.delete(q.id);
    renderQuestion();
  });
  $("#btn-crossout").addEventListener("click", () => {
    state.crossout = !state.crossout;
    renderQuestion();
  });
  $("#btn-hide-timer").addEventListener("click", () => {
    state.timerHidden = !state.timerHidden;
    $("#tb-timer").textContent = state.timerHidden ? "— : —" : "00:00";
    $("#btn-hide-timer").textContent = state.timerHidden ? "Show" : "Hide";
  });
  $("#btn-directions").addEventListener("click", () =>
    openModal("Directions", DIRECTIONS[currentQuestion().section])
  );
  $("#btn-reference").addEventListener("click", () =>
    openModal("Reference", REFERENCE)
  );
  $("#btn-quit").addEventListener("click", () => {
    if (confirm("Exit this set? Nothing will be saved, and the set resets as if you never started it."))
      discardSession();
  });
  $("#spr-input").addEventListener("input", (e) => {
    state.session.answers[currentQuestion().id] = e.target.value.trim();
    updateSprPreview();
    saveInProgress();
  });

  // modal
  $("#modal-close").addEventListener("click", () => $("#modal").classList.add("hidden"));
  $("#modal").addEventListener("click", (e) => {
    if (e.target.id === "modal") $("#modal").classList.add("hidden");
  });

  // draggable pane divider
  const divider = $("#pane-divider");
  divider.addEventListener("mousedown", (e) => {
    e.preventDefault();
    const move = (ev) => {
      const pct = Math.min(75, Math.max(25, (ev.clientX / window.innerWidth) * 100));
      document.documentElement.style.setProperty("--pane-split", pct + "%");
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  });

  // keyboard shortcuts, ignored while typing an SPR answer
  document.addEventListener("keydown", (e) => {
    if ($("#test").classList.contains("hidden")) return;
    if (e.target.tagName === "INPUT") {
      if (e.key === "Enter") nextQuestion();
      return;
    }
    const q = currentQuestion();
    if (!q) return;
    const key = e.key.toUpperCase();
    if (q.qtype === "mcq" && "ABCD".includes(key) && key.length === 1) {
      if (q.choices.find((c) => c.letter === key)) selectAnswer(key);
    } else if (["1", "2", "3", "4"].includes(e.key)) {
      const c = q.choices[parseInt(e.key, 10) - 1];
      if (c) selectAnswer(c.letter);
    } else if (e.key === "ArrowRight" || e.key === "Enter") nextQuestion();
    else if (e.key === "ArrowLeft") goTo(state.index - 1);
    else if (e.key === "Escape") $("#nav-pop").classList.add("hidden");
  });
}

/* ================================ boot ================================ */

(async function boot() {
  wire();
  try {
    await loadCatalog();
    showStep("section");
    renderResumeBanner();
  } catch (err) {
    document.body.innerHTML =
      `<p style="padding:40px;font-family:sans-serif">Could not load the question bank: ${err.message}</p>`;
  }
})();
