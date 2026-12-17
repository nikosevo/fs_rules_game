// team.html: pick a test, write your name, answer, submit to Supabase.
//
//   #/            list of open tests
//   #/t/<id>      a test: intro → answering (all questions on one page) → submitted
//
// Answers are kept in this browser while you work (a reload or a closed tab doesn't lose them)
// and sent when you press Submit, or automatically when the time limit runs out.
(function () {
  const { util, ui, cards, db, team } = App;
  const { esc, plural } = util;
  const LETTERS = "ABCDEFGH";
  const NAME = "fsrules.team.name";
  const DONE = "fsrules.team.done";
  const draftKey = (id) => "fsrules.team.draft." + id;

  const root = document.getElementById("view");
  let test = null, draft = null, timer = null, submitting = false, failed = null;
  let drag = null; // { qid, ref }

  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const saveDraft = () => save(draftKey(test.id), draft);
  const qById = (id) => test.questions.find((q) => q.id === id);

  // ---------------------------------------------------------------- list
  async function listView() {
    root.innerHTML = `<p class="muted">Loading tests…</p>`;
    let tests;
    try { tests = await db.listTests(); } catch (e) { root.innerHTML = team.errorHtml(e); return; }
    const done = load(DONE, {});
    root.innerHTML = `
      <div class="page-head">
        <div>
          <p class="eyebrow">Team tests</p>
          <h1>Pick a test</h1>
          <p class="lead">Your answers go to your team leader when you press Submit.</p>
        </div>
      </div>
      ${tests.length ? `<div class="grid">${tests.map((t) => {
        const s = team.settingsOf(t);
        const mine = done[t.id];
        const going = localStorage.getItem(draftKey(t.id));
        return `
          <a class="card sec-card" href="#/t/${encodeURIComponent(t.id)}">
            <div class="sec-top"><span class="sec-ref">${esc(t.title)}</span></div>
            <p class="muted small">${plural(t.question_count, "question")} · ${s.time_limit_min ? `${s.time_limit_min} min` : "no time limit"}</p>
            ${going ? `<span class="chip chip-risk">In progress</span>` : mine ? `<span class="chip chip-quiet">✓ Submitted as ${esc(mine.name)}</span>` : ""}
          </a>`;
      }).join("")}</div>`
      : ui.empty("No open tests", "Your team leader hasn't opened a test yet.")}`;
  }

  // ---------------------------------------------------------------- one test
  async function testView(id) {
    root.innerHTML = `<p class="muted">Loading…</p>`;
    try { test = await db.getTest(id); } catch (e) { root.innerHTML = team.errorHtml(e); return; }
    if (!test) { root.innerHTML = ui.empty("Test not found", "It may have been deleted.", `<a class="btn" href="#/">All tests</a>`); return; }
    test.s = team.settingsOf(test);
    draft = load(draftKey(id), null);
    if (draft) running();
    else intro();
  }

  function intro(msg = "") {
    const s = test.s;
    const done = load(DONE, {})[test.id];
    root.innerHTML = `
      <div class="card pad team-intro">
        <a class="back" href="#/">← All tests</a>
        <h1>${esc(test.title)}</h1>
        <p class="muted">${plural(test.questions.length, "question")} · ${team.typeCounts(test.questions)}</p>
        <p class="team-limit">${s.time_limit_min
          ? `⏱ <b>${s.time_limit_min} minutes</b>. The timer starts when you press Start and the test submits itself when time runs out.`
          : "No time limit."}</p>
        ${s.instructions ? `<div class="model-answer"><span class="label">Instructions</span><p>${esc(s.instructions)}</p></div>` : ""}
        ${done ? `<p class="muted small">You already submitted this test as ${esc(done.name)} (${team.fmtWhen(done.at)}). Starting again sends a second answer.</p>` : ""}
        ${test.is_open ? `
        <form class="team-start" data-act="start">
          <label class="field-label" for="who">Your name</label>
          <input id="who" class="input" name="name" maxlength="60" autocomplete="name" required value="${esc(localStorage.getItem(NAME) || "")}" placeholder="e.g. Nikos">
          <button class="btn btn-primary btn-lg" type="submit">Start test</button>
        </form>` : `<p class="risk-bad">This test is closed.</p>`}
        ${msg ? `<p class="risk-bad">${esc(msg)}</p>` : ""}
      </div>`;
    root.querySelector("#who")?.focus();
  }

  function start(name) {
    name = name.trim().slice(0, 60);
    if (!name) return intro("Write your name first.");
    localStorage.setItem(NAME, name);
    const ids = test.questions.map((q) => q.id);
    draft = {
      name,
      startedAt: Date.now(),
      order: test.s.shuffle_questions ? util.shuffle(ids) : ids,
      draws: Object.fromEntries(test.questions.filter((q) => q.type === "select_all" || q.type === "order").map((q) => [q.id, cards.draw(q)])),
      answers: {},
    };
    saveDraft();
    running();
  }

  // ---------------------------------------------------------------- answering
  const deadline = () => (test.s.time_limit_min ? draft.startedAt + test.s.time_limit_min * 60000 : null);
  const isAnswered = (q, a) => !!a && (q.type === "open" ? !!(a.text || "").trim()
    : q.type === "select_all" ? (a.picked || []).length > 0
    : q.type === "order" ? (a.seq || []).length > 0
    : a.choice !== undefined);
  const answeredCount = () => draft.order.filter((id) => qById(id) && isAnswered(qById(id), draft.answers[id])).length;
  const questionsInOrder = () => draft.order.map(qById).filter(Boolean);

  function inputHtml(q) {
    const a = draft.answers[q.id] || {};
    if (q.type === "open") {
      return `<textarea class="recall" rows="3" data-text placeholder="Type your answer">${esc(a.text || "")}</textarea>`;
    }
    if (q.type === "select_all") {
      const picked = new Set(a.picked || []);
      return `
        <p class="task-hint">Tick <b>every</b> true statement. At least one is true.</p>
        <div class="options">${draft.draws[q.id].map((r) => {
          const on = picked.has(r);
          return `<button class="opt opt-check${on ? " is-on" : ""}" data-toggle="${r}" aria-pressed="${on}">
            <span class="box" aria-hidden="true">${on ? "✓" : ""}</span><span>${esc(cards.card(q, r))}</span></button>`;
        }).join("")}</div>`;
    }
    if (q.type === "order") {
      const seq = a.seq || [];
      const pool = draft.draws[q.id].filter((r) => !seq.includes(r));
      return `
        <p class="task-hint">Drag the real steps into <b>your order</b>, first step on top. Some cards are fake: leave them out.</p>
        <div class="order">
          <div class="order-col">
            <span class="label">Your order</span>
            <ol class="dropzone seq" data-zone="seq">
              ${seq.map((r, i) => `
                <li class="step" draggable="true" data-ref="${r}">
                  <b class="step-num">${i + 1}</b><span class="step-text">${esc(cards.card(q, r))}</span>
                  <span class="step-ctl">
                    <button data-move="-1" data-ref="${r}" ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
                    <button data-move="1" data-ref="${r}" ${i === seq.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
                    <button data-remove="${r}" aria-label="Take out">×</button>
                  </span>
                </li>`).join("")}
              ${seq.length ? "" : `<li class="drop-empty">Drag steps here, or click a card</li>`}
            </ol>
          </div>
          <div class="order-col">
            <span class="label">Cards</span>
            <ul class="dropzone pool" data-zone="pool">
              ${pool.map((r) => `<li class="step" draggable="true" data-ref="${r}" data-add="${r}" title="Click to add as the next step"><span class="step-text">${esc(cards.card(q, r))}</span></li>`).join("")}
              ${pool.length ? "" : `<li class="drop-empty">All cards placed</li>`}
            </ul>
          </div>
        </div>`;
    }
    return `<div class="options">${q.options.map((opt, i) => `
      <button class="opt${a.choice === i ? " is-picked" : ""}" data-pick="${i}" aria-pressed="${a.choice === i}">
        <kbd>${LETTERS[i] || i + 1}</kbd><span>${esc(opt)}</span></button>`).join("")}</div>`;
  }

  function blockHtml(q, i, n) {
    const done = isAnswered(q, draft.answers[q.id]);
    return `
      <section class="card qcard tq${done ? " is-done" : ""}" data-qid="${esc(q.id)}" id="tq-${i + 1}">
        <div class="q-meta">
          <span class="tq-num">${i + 1} / ${n}</span>
          ${ui.typeChip(q.type)}
          ${q.section ? `<span class="q-section">${esc(q.section)}${q.section_title ? ` · ${esc(q.section_title)}` : ""}</span>` : ""}
          ${done ? `<span class="tq-done">✓ answered</span>` : ""}
        </div>
        <h2 class="q-text">${esc(q.question)}</h2>
        ${inputHtml(q)}
      </section>`;
  }

  function barHtml() {
    const n = draft.order.length, k = answeredCount();
    return `
      <div class="tbar-info">
        <strong>${esc(test.title)}</strong>
        <span class="muted small">${esc(draft.name)} · ${k} of ${n} answered</span>
      </div>
      <div class="progress tbar-progress"><span class="progress-fill" style="width:${util.pct(k, n)}%"></span></div>
      ${deadline() ? `<span class="tbar-time" id="tbar-time"></span>` : ""}
      <button class="btn btn-primary" data-act="submit" ${submitting ? "disabled" : ""}>${submitting ? "Submitting…" : "Submit"}</button>`;
  }

  function running() {
    const qs = questionsInOrder();
    root.innerHTML = `
      <div class="tbar card" id="tbar">${barHtml()}</div>
      <div class="tq-list">${qs.map((q, i) => blockHtml(q, i, qs.length)).join("")}</div>
      <div class="tq-end">
        <div id="submit-status"></div>
        <button class="btn btn-primary btn-lg" data-act="submit">Submit answers</button>
        <p class="muted small">You can change any answer until you submit.</p>
      </div>`;
    startTimer();
  }

  function refresh(q) {
    const qs = questionsInOrder();
    const i = qs.indexOf(q);
    const el = root.querySelector(`.tq[data-qid="${CSS.escape(q.id)}"]`);
    if (el) el.outerHTML = blockHtml(q, i, qs.length);
    updateBar();
  }
  function updateBar() {
    const bar = document.getElementById("tbar");
    if (bar) { bar.innerHTML = barHtml(); tick(); }
  }

  function setAnswer(q, patch) {
    draft.answers[q.id] = { ...(draft.answers[q.id] || {}), ...patch };
    saveDraft();
  }

  // ---------------------------------------------------------------- timer
  function startTimer() {
    clearInterval(timer);
    if (!deadline()) return;
    tick();
    timer = setInterval(tick, 1000);
  }
  function tick() {
    const el = document.getElementById("tbar-time");
    if (!el || !draft) return;
    const left = deadline() - Date.now();
    el.textContent = "⏱ " + team.fmtDuration(Math.max(0, left));
    el.classList.toggle("is-low", left < 60000);
    if (left <= 0 && !submitting && !failed) submit(true);
  }

  // ---------------------------------------------------------------- submit
  function buildRow(timedOut) {
    const items = {};
    let score = 0, total = 0;
    for (const q of questionsInOrder()) {
      const a = draft.answers[q.id];
      const checkable = q.type !== "open" || (q.keypoints && q.keypoints.length);
      const auto = !checkable ? null : isAnswered(q, a) ? cards.check(q, a) : false;
      if (auto !== null) { total++; if (auto) score++; }
      const shown = draft.draws[q.id];
      items[q.id] = { ...(a || {}), ...(shown ? { shown } : {}), auto };
    }
    return {
      test_id: test.id,
      name: draft.name,
      answers: { order: draft.order, items, test_updated_at: test.updated_at },
      score, total,
      started_at: new Date(draft.startedAt).toISOString(),
      finished_at: new Date().toISOString(),
      timed_out: !!timedOut,
    };
  }

  async function submit(timedOut = false) {
    if (submitting) return;
    if (!timedOut) {
      const missing = draft.order.length - answeredCount();
      if (missing && !confirm(`${plural(missing, "question")} not answered. Submit anyway?`)) return;
    }
    clearInterval(timer);
    submitting = true;
    failed = null;
    updateBar();
    const row = failed?.row || buildRow(timedOut);
    try {
      await db.submit(row);
    } catch (e) {
      submitting = false;
      failed = { row, error: e };
      updateBar();
      showFailure();
      return;
    }
    submitting = false;
    localStorage.removeItem(draftKey(test.id));
    const done = load(DONE, {});
    done[test.id] = { name: row.name, at: row.finished_at };
    save(DONE, done);
    doneView(row);
  }

  function showFailure() {
    const box = document.getElementById("submit-status");
    if (!box) return;
    box.innerHTML = `
      <div class="feedback fb-bad" role="alert">
        <strong>Your answers weren't sent</strong>
        <p>${esc(failed.error.message)}</p>
        <p>They're still saved in this browser. Try again, or download them and send the file to your team leader.</p>
        <div class="actions">
          <button class="btn btn-primary" data-act="retry">Try again</button>
          <button class="btn" data-act="download">Download my answers</button>
        </div>
      </div>`;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function retry() {
    if (!failed || submitting) return;
    const { row } = failed;
    submitting = true;
    updateBar();
    try { await db.submit(row); } catch (e) { submitting = false; failed = { row, error: e }; updateBar(); showFailure(); return; }
    submitting = false;
    failed = null;
    localStorage.removeItem(draftKey(test.id));
    const done = load(DONE, {});
    done[test.id] = { name: row.name, at: row.finished_at };
    save(DONE, done);
    doneView(row);
  }

  function download() {
    const row = failed?.row || buildRow(false);
    const blob = new Blob([JSON.stringify(row, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${test.id}-${team.slug(row.name)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function doneView(row) {
    const s = test.s;
    const qs = row.answers.order.map(qById).filter(Boolean);
    const byHand = qs.filter((q) => row.answers.items[q.id].auto === null).length;
    draft = null;
    root.innerHTML = `
      <div class="card pad team-intro">
        <p class="eyebrow">Submitted</p>
        <h1>Thanks, ${esc(row.name)}.</h1>
        <p class="lead">Your answers to <b>${esc(test.title)}</b> are with your team leader.${row.timed_out ? " Time ran out, so the test was submitted automatically." : ""}</p>
        ${s.show_score ? `
          <p class="team-score"><strong>${row.score}</strong> / ${row.total} right
            <span class="muted small">(auto-checked${byHand ? `; ${plural(byHand, "typed answer")} checked by hand` : ""})</span></p>` : ""}
        <div class="actions"><a class="btn" href="#/">All tests</a></div>
      </div>
      ${s.show_answers ? `
        <h2 class="section-title">Your answers</h2>
        <ul class="miss-list">${qs.map((q, i) => `
          <li class="miss">
            <p class="miss-q"><span class="muted">${i + 1}.</span> ${esc(q.question)}</p>
            ${team.answerHtml(q, row.answers.items[q.id])}
            ${q.explanation ? `<p class="muted small">${esc(q.explanation)}</p>` : ""}
          </li>`).join("")}</ul>` : ""}`;
    window.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- events
  function onClick(e) {
    const t = e.target.closest("[data-act],[data-pick],[data-toggle],[data-add],[data-remove],[data-move]");
    if (!t) return;
    const act = t.dataset.act;
    if (act === "submit") return submit(false);
    if (act === "retry") return retry();
    if (act === "download") return download();
    if (!draft || submitting) return;
    const q = qById(t.closest("[data-qid]")?.dataset.qid);
    if (!q) return;
    const a = draft.answers[q.id] || {};
    if (t.dataset.pick !== undefined) setAnswer(q, { choice: Number(t.dataset.pick) });
    else if (t.dataset.toggle) {
      const picked = new Set(a.picked || []);
      picked.has(t.dataset.toggle) ? picked.delete(t.dataset.toggle) : picked.add(t.dataset.toggle);
      setAnswer(q, { picked: draft.draws[q.id].filter((r) => picked.has(r)) });
    } else if (t.dataset.add) place(q, t.dataset.add);
    else if (t.dataset.remove) place(q, t.dataset.remove, -1);
    else if (t.dataset.move) {
      const seq = a.seq || [], i = seq.indexOf(t.dataset.ref);
      place(q, t.dataset.ref, Math.max(0, Math.min(seq.length - 1, i + Number(t.dataset.move))));
      return;
    }
    refresh(q);
  }

  // Put `ref` into q's sequence at `at` (end if omitted), or take it out (at = -1).
  function place(q, ref, at) {
    const seq = (draft.answers[q.id]?.seq || []).filter((r) => r !== ref);
    if (at !== -1) seq.splice(at ?? seq.length, 0, ref);
    setAnswer(q, { seq });
    refresh(q);
  }

  let typingSave = null;
  function onInput(e) {
    if (!e.target.matches("[data-text]") || !draft) return;
    const q = qById(e.target.closest("[data-qid]").dataset.qid);
    const before = isAnswered(q, draft.answers[q.id]);
    draft.answers[q.id] = { text: e.target.value };
    clearTimeout(typingSave);
    typingSave = setTimeout(saveDraft, 300);
    if (before !== isAnswered(q, draft.answers[q.id])) {
      e.target.closest(".tq").classList.toggle("is-done", !before);
      updateBar();
    }
  }

  // drag and drop for order questions
  function dropIndex(list, y) {
    const items = [...list.querySelectorAll("li[data-ref]")].filter((li) => li.dataset.ref !== drag.ref);
    const i = items.findIndex((li) => { const r = li.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return { items, at: i < 0 ? items.length : i };
  }
  function clearMarks() {
    root.querySelectorAll(".drop-line").forEach((el) => el.remove());
    root.querySelectorAll(".dropzone.is-over").forEach((el) => el.classList.remove("is-over"));
  }
  function zoneFor(e) {
    const zone = drag && e.target.closest?.(".dropzone");
    return zone && zone.closest("[data-qid]").dataset.qid === drag.qid ? zone : null;
  }
  root.addEventListener("dragstart", (e) => {
    const li = e.target.closest?.("li[data-ref]");
    if (!li || !draft || submitting) return;
    drag = { qid: li.closest("[data-qid]").dataset.qid, ref: li.dataset.ref };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", drag.ref);
    requestAnimationFrame(() => li.classList.add("is-dragging"));
  });
  root.addEventListener("dragover", (e) => {
    const zone = zoneFor(e);
    if (!zone) return;
    e.preventDefault();
    clearMarks();
    zone.classList.add("is-over");
    if (zone.dataset.zone !== "seq") return;
    const { items, at } = dropIndex(zone, e.clientY);
    const line = document.createElement("li");
    line.className = "drop-line";
    zone.insertBefore(line, items[at] || null);
  });
  root.addEventListener("drop", (e) => {
    const zone = zoneFor(e);
    if (!zone) return;
    e.preventDefault();
    const { qid, ref } = drag;
    const at = zone.dataset.zone === "seq" ? dropIndex(zone, e.clientY).at : -1;
    drag = null;
    place(qById(qid), ref, at);
  });
  root.addEventListener("dragend", () => { drag = null; clearMarks(); });

  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("submit", (e) => {
    if (e.target.dataset.act !== "start") return;
    e.preventDefault();
    start(new FormData(e.target).get("name") || "");
  });
  // Warn before leaving mid-test (answers are saved, but the timer keeps running).
  window.addEventListener("beforeunload", (e) => { if (draft && !submitting) { saveDraft(); e.preventDefault(); } });

  // ---------------------------------------------------------------- router
  function route() {
    clearInterval(timer);
    test = null; draft = null; failed = null; submitting = false;
    if (!db.connection) { root.innerHTML = team.setupHtml(); team.bindSetup(root); return; }
    const [name, id] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    window.scrollTo(0, 0);
    if (name === "t" && id) testView(id);
    else listView();
  }
  window.addEventListener("hashchange", route);
  route();
})();
