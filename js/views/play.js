// The test itself: one question at a time with a progress bar.
//
// Keys: 1-4 / A-D pick an option · Enter or → next · F flag
//       Recall questions: Enter checks the typed answer (Shift+Enter = new line).
//       Graded automatically: correct only if every required key point is hit.
(function () {
  const { bank, store, ui, util, session } = App;
  const { esc } = util;
  const LETTERS = "ABCDEFGH";
  const SEGMENT_LIMIT = 60; // above this, the progress bar is a plain fill

  let root;

  const cur = () => session.active();
  const curQ = () => bank.get(cur().qids[cur().i]);
  const curA = () => cur().answers[cur().qids[cur().i]];
  const isExam = () => cur().feedback === "exam";

  function progressBar(s) {
    const n = s.qids.length;
    const done = Object.keys(s.answers).length;
    if (n > SEGMENT_LIMIT) {
      return `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}">
        <span class="progress-fill" style="width:${util.pct(done, n)}%"></span></div>`;
    }
    const segs = s.qids.map((id, i) => {
      const a = s.answers[id];
      const cls = a ? (s.feedback === "exam" ? "done" : a.correct ? "ok" : "bad") : i === s.i ? "now" : "";
      return `<span class="pseg ${cls}"></span>`;
    }).join("");
    return `<div class="progress segs" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}">${segs}</div>`;
  }

  function optionsHtml(q, a) {
    const showTruth = a && !isExam();
    return `<div class="options">${q.options.map((opt, i) => {
      let cls = "";
      if (a) {
        if (showTruth && i === q.answer_index) cls = "is-right";
        else if (showTruth && i === a.choice) cls = "is-wrong";
        else if (!showTruth && i === a.choice) cls = "is-picked";
        else cls = "is-dim";
      }
      return `<button class="opt ${cls}" data-choice="${i}" ${a ? "disabled" : ""}>
        <kbd>${LETTERS[i]}</kbd><span>${esc(opt)}</span></button>`;
    }).join("")}</div>`;
  }

  function feedbackHtml(q, a) {
    if (!a || isExam()) return "";
    const right = a.correct;
    return `
      <div class="feedback ${right ? "fb-ok" : "fb-bad"}" role="status">
        <strong>${right ? "✓ Correct" : "✕ Not quite"}</strong>
        ${!right && q.type !== "open" ? `<p>Answer: <b>${esc(q.options[q.answer_index])}</b></p>` : ""}
        ${q.explanation ? `<p>${esc(q.explanation)}</p>` : ""}
        <p class="fb-rules">See ${ui.rules(q)}</p>
      </div>`;
  }

  function openHtml(q, a) {
    if (!a) {
      return `
        <textarea id="recall" class="recall" rows="3"
          placeholder="Type your answer. Enter to check, Shift+Enter for a new line."></textarea>
        <div class="recall-actions">
          <span class="muted small">Correct only if every key point is there.</span>
          <button class="btn btn-primary" data-act="submit">Check answer</button>
        </div>`;
    }
    if (isExam()) {
      return `<div class="your-answer"><span class="label">You wrote</span><p>${esc(a.text || "(nothing)")}</p></div>
        <p class="muted small">Answer saved. You'll see how it went at the end.</p>`;
    }
    return `
      ${a.text ? `<div class="your-answer"><span class="label">You wrote</span><p>${esc(a.text)}</p></div>` : ""}
      ${ui.keypoints(App.grader.grade(q, a.text || ""))}
      <div class="model-answer">
        <span class="label">Rulebook answer</span>
        <p>${esc(q.answer)}</p>
        ${q.explanation ? `<p class="muted">${esc(q.explanation)}</p>` : ""}
        <p class="fb-rules">See ${ui.rules(q)}</p>
      </div>`;
  }

  function render() {
    const s = cur();
    const q = curQ();
    const a = curA();
    const n = s.qids.length;
    const last = s.i === n - 1;
    const flagged = store.isFlagged(q.id);
    const typed = root.querySelector("#recall")?.value;

    root.innerHTML = `
      <div class="play">
        <div class="play-top">
          <a class="back" href="#/" title="Your place is saved; resume from Home">← Save & exit</a>
          <div class="play-title"><span class="muted">${esc(s.eyebrow)}</span> ${esc(s.title)}</div>
          <button class="btn btn-ghost btn-sm" data-act="end">End test</button>
        </div>
        <div class="progress-row">
          ${progressBar(s)}
          <span class="counter"><strong>${s.i + 1}</strong> / ${n}</span>
        </div>

        <article class="card qcard">
          <div class="q-meta">
            ${ui.critChip(q.criticality)} ${ui.riskChip(q.id)} ${ui.typeChip(q.type)}
            ${q.cross_rule ? `<span class="chip chip-quiet">Cross-rule</span>` : ""}
            <span class="q-section">${esc(q.section)} · ${esc(q.section_title)}</span>
            <button class="flag${flagged ? " on" : ""}" data-act="flag" title="Flag for later (F)" aria-pressed="${flagged}">
              ${flagged ? "★ Flagged" : "☆ Flag"}</button>
          </div>
          <h2 class="q-text">${esc(q.question)}</h2>
          ${q.type === "open" ? openHtml(q, a) : optionsHtml(q, a)}
          ${q.type === "open" ? "" : feedbackHtml(q, a)}
        </article>

        <div class="play-foot">
          <span class="keys muted small">${q.type === "open" ? "Enter check · Shift+Enter new line" : "1–4 or A–D answer"} · Enter next · F flag</span>
          <button class="btn btn-primary" data-act="next" ${a ? "" : "disabled"} ${q.type === "open" && !a ? "hidden" : ""}>${last ? "See results" : "Next →"}</button>
        </div>
      </div>`;

    const ta = root.querySelector("#recall");
    if (ta) { if (typed) ta.value = typed; ta.focus(); }
    else root.querySelector('[data-act="next"]:not([disabled])')?.focus();
  }

  function choose(i) {
    const q = curQ();
    if (curA() || q.type === "open" || i >= q.options.length) return;
    session.answer({ correct: i === q.answer_index, choice: i });
    render();
  }

  // Grade a typed recall answer: correct only when every required key point is hit.
  function submit() {
    const q = curQ();
    if (curA() || q.type !== "open") return;
    const text = (root.querySelector("#recall")?.value || "").trim();
    const g = App.grader.grade(q, text);
    session.answer({ correct: g.passed, text, hit: g.requiredHit, of: g.required });
    if (isExam()) advance();
    else render();
  }

  function advance() {
    if (!curA()) return;
    if (session.next()) render();
    else finish();
  }

  function finish() {
    const summary = session.finish();
    location.hash = "#/results/" + summary.id;
  }

  function onClick(e) {
    const t = e.target.closest("[data-choice],[data-act]");
    if (!t) return;
    if (t.dataset.choice) choose(Number(t.dataset.choice));
    else if (t.dataset.act === "next") advance();
    else if (t.dataset.act === "submit") submit();
    else if (t.dataset.act === "flag") { store.toggleFlag(curQ().id); render(); }
    else if (t.dataset.act === "end") {
      const answered = Object.keys(cur().answers).length;
      if (!answered) { session.abandon(); location.hash = "#/"; return; }
      if (confirm(`End now and score the ${answered} answered question(s)?`)) finish();
    }
  }

  function onKey(e) {
    if (e.target.matches("#recall")) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.target.matches("textarea, input")) return;
    const k = e.key.toLowerCase();
    const q = curQ();
    if (k === "enter" || k === "arrowright") {
      if (e.target.matches("button:not([data-act=next])")) return; // let focused buttons click
      e.preventDefault();
      advance();
    } else if (k === "f") {
      store.toggleFlag(q.id); render();
    } else if (q.type === "open") {
      return;
    } else if (/^[1-8]$/.test(k)) choose(Number(k) - 1);
    else if (/^[a-h]$/.test(k)) choose(LETTERS.indexOf(k.toUpperCase()));
  }

  App.views.play = {
    render(el) {
      root = el;
      if (!cur()) {
        root.innerHTML = ui.empty("No test running", "Pick a section or a test to start.", `<a class="btn btn-primary" href="#/">Choose a test</a>`);
        return;
      }
      render();
      root.addEventListener("click", onClick);
      document.addEventListener("keydown", onKey);
      return () => {
        root.removeEventListener("click", onClick);
        document.removeEventListener("keydown", onKey);
      };
    },
  };
})();
