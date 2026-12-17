// The test itself: one question at a time with a progress bar.
//
// Keys: 1-4 / A-D pick an option · Enter or → next · F flag
//       Recall: Enter checks the typed answer (Shift+Enter = new line). Correct only if every key point is there.
//       Select all: 1-6 tick / untick · Enter checks. Correct only if exactly the true ones are ticked.
//       Put in order: drag cards (or click / 1-9, 0 to add) · Backspace removes the last · Enter checks.
(function () {
  const { bank, store, ui, util, session } = App;
  const { esc } = util;
  const LETTERS = "ABCDEFGH";
  const SEGMENT_LIMIT = 60; // above this, the progress bar is a plain fill

  let root;
  // Work in progress on the current select_all / order question (not saved until checked).
  let wip = { qid: null, picked: new Set(), seq: [] };
  let dragRef = null;

  const cur = () => session.active();
  const curQ = () => bank.get(cur().qids[cur().i]);
  const curA = () => cur().answers[cur().qids[cur().i]];
  const isExam = () => cur().feedback === "exam";
  const isTyped = (q) => q.type === "open";
  const isCards = (q) => q.type === "select_all" || q.type === "order";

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
        ${!right ? `<p>Answer: <b>${esc(q.options[q.answer_index])}</b></p>` : ""}
        ${q.explanation ? `<p>${esc(q.explanation)}</p>` : ""}
        <p class="fb-rules">See ${ui.rules(q)}</p>
      </div>`;
  }

  function modelAnswer(q) {
    return `
      <div class="model-answer">
        <span class="label">Rulebook answer</span>
        <p>${esc(q.answer)}</p>
        ${q.explanation ? `<p class="muted">${esc(q.explanation)}</p>` : ""}
        <p class="fb-rules">See ${ui.rules(q)}</p>
      </div>`;
  }

  const savedNote = `<p class="muted small">Answer saved. You'll see how it went at the end.</p>`;

  function openHtml(q, a) {
    if (!a) {
      return `
        <textarea id="recall" class="recall" rows="3"
          placeholder="Type your answer. Enter to check, Shift+Enter for a new line."></textarea>
        <div class="recall-actions">
          <span class="muted small">Correct if every key point is there (✓ or ~).</span>
          <button class="btn btn-primary" data-act="submit">Check answer</button>
        </div>`;
    }
    if (isExam()) {
      return `<div class="your-answer"><span class="label">You wrote</span><p>${esc(a.text || "(nothing)")}</p></div>${savedNote}`;
    }
    return `
      ${a.text ? `<div class="your-answer"><span class="label">You wrote</span><p>${esc(a.text)}</p></div>` : ""}
      ${ui.keypoints(App.grader.grade(q, a.text || ""))}
      ${modelAnswer(q)}`;
  }

  // Tick every true statement.
  function selectHtml(q, a) {
    if (a) {
      if (isExam()) {
        return `<ul class="marks plain">${a.picked.map((r) => `<li><span class="kp-icon">☑</span><span>${esc(bank.card(q, r))}</span></li>`).join("")}</ul>${savedNote}`;
      }
      return ui.selectReview(q, a) + modelAnswer(q);
    }
    const shown = session.draw(q);
    return `
      <p class="task-hint">Tick <b>every</b> true statement. At least one is true; it could be just one.</p>
      <div class="options">${shown.map((r, i) => {
        const on = wip.picked.has(r);
        return `<button class="opt opt-check${on ? " is-on" : ""}" data-toggle="${r}" aria-pressed="${on}">
          <kbd>${i + 1}</kbd><span class="box" aria-hidden="true">${on ? "✓" : ""}</span><span>${esc(bank.card(q, r))}</span></button>`;
      }).join("")}</div>
      <div class="recall-actions">
        <span class="muted small">${wip.picked.size} ticked · correct only if exactly the true ones are ticked</span>
        <button class="btn btn-primary" data-act="submit" ${wip.picked.size ? "" : "disabled"}>Check answer</button>
      </div>`;
  }

  // Drag the real steps into order; leave the fake ones out.
  function orderHtml(q, a) {
    if (a) {
      if (isExam()) {
        return `<ol class="marks plain">${a.seq.map((r, i) => `<li><span class="kp-icon">${i + 1}</span><span>${esc(bank.card(q, r))}</span></li>`).join("")}</ol>${savedNote}`;
      }
      return ui.orderReview(q, a) + modelAnswer(q);
    }
    const pool = session.draw(q).filter((r) => !wip.seq.includes(r));
    const last = wip.seq.length - 1;
    return `
      <p class="task-hint">Drag the real steps into <b>your order</b>, first step on top. Some cards are fake: leave them out.</p>
      <div class="order">
        <div class="order-col">
          <span class="label">Your order</span>
          <ol class="dropzone seq" data-zone="seq">
            ${wip.seq.map((r, i) => `
              <li class="step" draggable="true" data-ref="${r}">
                <b class="step-num">${i + 1}</b><span class="step-text">${esc(bank.card(q, r))}</span>
                <span class="step-ctl">
                  <button data-move="-1" data-ref="${r}" ${i === 0 ? "disabled" : ""} title="Move up" aria-label="Move up">↑</button>
                  <button data-move="1" data-ref="${r}" ${i === last ? "disabled" : ""} title="Move down" aria-label="Move down">↓</button>
                  <button data-remove="${r}" title="Take out" aria-label="Take out">×</button>
                </span>
              </li>`).join("")}
            ${wip.seq.length ? "" : `<li class="drop-empty">Drag steps here, or click a card</li>`}
          </ol>
        </div>
        <div class="order-col">
          <span class="label">Cards</span>
          <ul class="dropzone pool" data-zone="pool">
            ${pool.map((r, i) => `
              <li class="step" draggable="true" data-ref="${r}" data-add="${r}" title="Click to add as the next step">
                ${i < 10 ? `<kbd>${(i + 1) % 10}</kbd>` : ""}<span class="step-text">${esc(bank.card(q, r))}</span>
              </li>`).join("")}
            ${pool.length ? "" : `<li class="drop-empty">All cards placed</li>`}
          </ul>
        </div>
      </div>
      <div class="recall-actions">
        <span class="muted small">Correct only if exactly the real steps are in, in the right order.</span>
        <button class="btn btn-primary" data-act="submit" ${wip.seq.length ? "" : "disabled"}>Check order</button>
      </div>`;
  }

  function bodyHtml(q, a) {
    if (q.type === "open") return openHtml(q, a);
    if (q.type === "select_all") return selectHtml(q, a);
    if (q.type === "order") return orderHtml(q, a);
    return optionsHtml(q, a) + feedbackHtml(q, a);
  }

  const KEYS = {
    open: "Enter check · Shift+Enter new line",
    select_all: "1–6 tick · Enter check",
    order: "Drag or click · 1–0 add · Backspace remove last · Enter check",
  };

  function render() {
    const s = cur();
    const q = curQ();
    const a = curA();
    const n = s.qids.length;
    const last = s.i === n - 1;
    const flagged = store.isFlagged(q.id);
    const typed = root.querySelector("#recall")?.value;
    if (wip.qid !== q.id) wip = { qid: q.id, picked: new Set(), seq: [] };
    const needsCheck = (isTyped(q) || isCards(q)) && !a;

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
          ${bodyHtml(q, a)}
        </article>

        <div class="play-foot">
          <span class="keys muted small">${KEYS[q.type] || "1–4 or A–D answer"} · Enter next · F flag</span>
          <button class="btn btn-primary" data-act="next" ${a ? "" : "disabled"} ${needsCheck ? "hidden" : ""}>${last ? "See results" : "Next →"}</button>
        </div>
      </div>`;

    const ta = root.querySelector("#recall");
    if (ta) { if (typed) ta.value = typed; ta.focus(); }
    else if (a) root.querySelector('[data-act="next"]:not([disabled])')?.focus();
  }

  function choose(i) {
    const q = curQ();
    if (curA() || !q.options || i >= q.options.length) return;
    session.answer({ correct: i === q.answer_index, choice: i });
    render();
  }

  function toggle(ref) {
    if (curA()) return;
    wip.picked.has(ref) ? wip.picked.delete(ref) : wip.picked.add(ref);
    render();
  }

  // Put `ref` into the sequence at index `at` (end if omitted), or take it out (at = -1).
  function place(ref, at) {
    if (curA()) return;
    const seq = wip.seq.filter((r) => r !== ref);
    if (at !== -1) seq.splice(at ?? seq.length, 0, ref);
    wip.seq = seq;
    render();
  }

  function move(ref, by) {
    const i = wip.seq.indexOf(ref);
    if (i < 0) return;
    place(ref, Math.max(0, Math.min(wip.seq.length - 1, i + by)));
  }

  function submit() {
    const q = curQ();
    if (curA()) return;
    if (q.type === "open") {
      const text = (root.querySelector("#recall")?.value || "").trim();
      const g = App.grader.grade(q, text);
      session.answer({ correct: g.passed, text, hit: g.requiredHit, of: g.required });
    } else if (q.type === "select_all") {
      if (!wip.picked.size) return;
      const shown = session.draw(q);
      const picked = shown.filter((r) => wip.picked.has(r));
      session.answer({ correct: session.gradeSelect(shown, picked), shown, picked });
    } else if (q.type === "order") {
      if (!wip.seq.length) return;
      session.answer({ correct: session.gradeOrder(q, wip.seq), shown: session.draw(q), seq: wip.seq.slice() });
    } else return;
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
    const t = e.target.closest("[data-choice],[data-act],[data-toggle],[data-add],[data-remove],[data-move]");
    if (!t) return;
    if (t.dataset.choice) choose(Number(t.dataset.choice));
    else if (t.dataset.toggle) toggle(t.dataset.toggle);
    else if (t.dataset.add) place(t.dataset.add);
    else if (t.dataset.remove) place(t.dataset.remove, -1);
    else if (t.dataset.move) move(t.dataset.ref, Number(t.dataset.move));
    else if (t.dataset.act === "next") advance();
    else if (t.dataset.act === "submit") submit();
    else if (t.dataset.act === "flag") { store.toggleFlag(curQ().id); render(); }
    else if (t.dataset.act === "end") {
      const answered = Object.keys(cur().answers).length;
      if (!answered) { session.abandon(); location.hash = "#/"; return; }
      if (confirm(`End now and score the ${answered} answered question(s)?`)) finish();
    }
  }

  // ---- drag and drop (order questions) ----
  function dropIndex(list, y) {
    const items = [...list.querySelectorAll("li[data-ref]")].filter((li) => li.dataset.ref !== dragRef);
    const i = items.findIndex((li) => { const r = li.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return { items, at: i < 0 ? items.length : i };
  }
  function clearDropMarks() {
    root.querySelectorAll(".drop-line").forEach((el) => el.remove());
    root.querySelectorAll(".dropzone.is-over").forEach((el) => el.classList.remove("is-over"));
  }
  function onDragStart(e) {
    const li = e.target.closest?.("li[data-ref]");
    if (!li || curA()) return;
    dragRef = li.dataset.ref;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", dragRef);
    requestAnimationFrame(() => li.classList.add("is-dragging"));
  }
  function onDragOver(e) {
    const zone = dragRef && e.target.closest?.(".dropzone");
    if (!zone) return;
    e.preventDefault();
    clearDropMarks();
    zone.classList.add("is-over");
    if (zone.dataset.zone !== "seq") return;
    const { items, at } = dropIndex(zone, e.clientY);
    const line = document.createElement("li");
    line.className = "drop-line";
    zone.insertBefore(line, items[at] || null);
  }
  function onDrop(e) {
    const zone = dragRef && e.target.closest?.(".dropzone");
    if (!zone) return;
    e.preventDefault();
    const ref = dragRef;
    const at = zone.dataset.zone === "seq" ? dropIndex(zone, e.clientY).at : -1;
    dragRef = null;
    place(ref, at);
  }
  function onDragEnd() {
    dragRef = null;
    clearDropMarks();
    root.querySelectorAll(".is-dragging").forEach((el) => el.classList.remove("is-dragging"));
  }

  function onKey(e) {
    if (e.target.matches("#recall")) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches("textarea, input")) return;
    const k = e.key.toLowerCase();
    const q = curQ();
    const a = curA();
    if (k === "enter" || k === "arrowright") {
      if (e.target.matches("button:not([data-act=next])")) return; // let focused buttons click
      e.preventDefault();
      if (!a && isCards(q)) { if (k === "enter") submit(); }
      else advance();
    } else if (k === "f") {
      store.toggleFlag(q.id); render();
    } else if (a || q.type === "open") {
      return;
    } else if (q.type === "select_all") {
      const r = session.draw(q)[Number(k) - 1];
      if (/^[1-9]$/.test(k) && r) toggle(r);
    } else if (q.type === "order") {
      const pool = session.draw(q).filter((r) => !wip.seq.includes(r));
      const n = k === "0" ? 10 : Number(k);
      if (/^[0-9]$/.test(k) && pool[n - 1]) place(pool[n - 1]);
      else if (k === "backspace" && wip.seq.length) { e.preventDefault(); place(wip.seq[wip.seq.length - 1], -1); }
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
      const on = [["click", onClick], ["dragstart", onDragStart], ["dragover", onDragOver], ["drop", onDrop], ["dragend", onDragEnd]];
      for (const [ev, fn] of on) root.addEventListener(ev, fn);
      document.addEventListener("keydown", onKey);
      return () => {
        for (const [ev, fn] of on) root.removeEventListener(ev, fn);
        document.removeEventListener("keydown", onKey);
      };
    },
  };
})();
