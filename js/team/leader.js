// leader.html: upload tests, open/close them, read everyone's answers.
//
//   #/                 all tests (open and closed) with submission counts
//   #/upload           upload a test JSON
//   #/results/<id>     everyone's answers to one test (by person or by question), CSV / JSON export
(function () {
  const { util, ui, db, team } = App;
  const { esc, plural } = util;
  const root = document.getElementById("view");
  let flash = "";
  let parsed = null; // the uploaded file, between choosing it and saving

  const teamLink = (id) => new URL(`team.html#/t/${encodeURIComponent(id)}`, location.href).href;
  const go = (hash, msg = "") => { flash = msg; if (location.hash === hash) route(); else location.hash = hash; };
  const flashHtml = () => { const m = flash; flash = ""; return m ? `<div class="feedback fb-ok" role="status"><strong>${esc(m)}</strong></div>` : ""; };

  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); } catch { prompt("Copy this link:", text); return; }
    const old = btn.textContent;
    btn.textContent = "Copied ✓";
    setTimeout(() => (btn.textContent = old), 1500);
  }

  // ---------------------------------------------------------------- tests
  async function listView() {
    root.innerHTML = `<p class="muted">Loading…</p>`;
    let tests, counts;
    try { [tests, counts] = await Promise.all([db.listTests(true), db.submissionCounts()]); }
    catch (e) { root.innerHTML = team.errorHtml(e); return; }
    root.innerHTML = `
      ${flashHtml()}
      <div class="page-head">
        <div>
          <p class="eyebrow">Team leader</p>
          <h1>Tests</h1>
          <p class="lead">Upload a test, send the team the link, read the answers here. Closed tests are hidden from the team's list.</p>
        </div>
        <a class="btn btn-primary btn-lg" href="#/upload">Upload test</a>
      </div>
      ${tests.length ? `
      <div class="card table-card">
        <table class="table">
          <thead><tr><th>Test</th><th class="num">Questions</th><th class="num">Time</th><th class="num">Answers</th><th>Status</th><th></th></tr></thead>
          <tbody>${tests.map((t) => {
            const s = team.settingsOf(t);
            return `
            <tr data-id="${esc(t.id)}">
              <td><a href="#/results/${encodeURIComponent(t.id)}"><b>${esc(t.title)}</b></a><br><span class="muted small">${esc(t.id)} · updated ${team.fmtWhen(t.updated_at)}</span></td>
              <td class="num">${t.question_count}</td>
              <td class="num">${s.time_limit_min ? `${s.time_limit_min} min` : "—"}</td>
              <td class="num"><a href="#/results/${encodeURIComponent(t.id)}">${counts[t.id] || 0}</a></td>
              <td><button class="btn btn-sm ${t.is_open ? "btn-ok" : ""}" data-act="toggle" data-open="${t.is_open}" title="${t.is_open ? "Close: hide from the team" : "Open: show to the team"}">${t.is_open ? "● Open" : "○ Closed"}</button></td>
              <td class="row-actions">
                <a class="btn btn-sm" href="#/results/${encodeURIComponent(t.id)}">Answers</a>
                <button class="btn btn-sm" data-act="copy">Copy link</button>
                <button class="btn btn-sm btn-ghost danger" data-act="delete" title="Delete the test and all its answers">Delete</button>
              </td>
            </tr>`;
          }).join("")}</tbody>
        </table>
      </div>` : ui.empty("No tests yet", "Upload a test JSON to get started.", `<a class="btn btn-primary" href="#/upload">Upload test</a>`)}
      <p class="muted small team-foot">Team page: <a class="link" href="team.html">${esc(new URL("team.html", location.href).href)}</a></p>`;
  }

  async function onListClick(e) {
    const t = e.target.closest("[data-act]");
    const row = t?.closest("tr[data-id]");
    if (!row) return;
    const id = row.dataset.id;
    try {
      if (t.dataset.act === "copy") return copy(teamLink(id), t);
      if (t.dataset.act === "toggle") { t.disabled = true; await db.setOpen(id, t.dataset.open !== "true"); return listView(); }
      if (t.dataset.act === "delete") {
        if (!confirm(`Delete test "${id}" and ALL its answers? This can't be undone.`)) return;
        await db.deleteTest(id);
        go("#/", `Deleted ${id}.`);
      }
    } catch (err) { alert(err.message); listView(); }
  }

  // ---------------------------------------------------------------- upload
  function uploadView() {
    root.innerHTML = `
      <div class="page-head">
        <div>
          <a class="back" href="#/">← Tests</a>
          <h1>Upload a test</h1>
          <p class="lead">A JSON file with <code>title</code>, <code>settings</code> and <code>questions</code>.
            The format is in the README; <a class="link" href="data/test.example.json" download>download an example</a>.</p>
        </div>
      </div>
      <label class="card drop-file" id="drop-file">
        <input type="file" accept=".json,application/json" hidden id="file">
        <strong>Drop the test JSON here</strong>
        <span class="muted">or click to choose a file</span>
      </label>
      <details class="paste">
        <summary class="muted small">…or paste the JSON</summary>
        <textarea class="recall mono" rows="8" id="paste" placeholder='{ "title": "…", "settings": { … }, "questions": [ … ] }'></textarea>
        <button class="btn btn-sm" data-act="parse-paste">Read pasted JSON</button>
      </details>
      <div id="preview"></div>`;
  }

  function readFile(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => preview(r.result, file.name);
    r.readAsText(file);
  }

  function preview(text, filename) {
    parsed = team.parseTestFile(text, filename);
    const box = document.getElementById("preview");
    if (parsed.errors.length) {
      box.innerHTML = `<div class="feedback fb-bad" role="alert"><strong>Can't use this file</strong>
        <ul>${parsed.errors.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join("")}</ul>
        ${parsed.errors.length > 20 ? `<p>…and ${parsed.errors.length - 20} more.</p>` : ""}</div>`;
      parsed = null;
      return;
    }
    const s = parsed.settings;
    box.innerHTML = `
      <form class="card pad upload-form" data-act="save">
        <h2>${plural(parsed.questions.length, "question")}</h2>
        <p class="muted small">${team.typeCounts(parsed.questions)}</p>
        ${parsed.warnings.map((w) => `<p class="mk-left">${esc(w)}</p>`).join("")}
        <div class="form-grid">
          <label><span class="field-label">Title</span><input class="input" name="title" required maxlength="200" value="${esc(parsed.title)}"></label>
          <label><span class="field-label">Test id (in the link)</span><input class="input" name="id" required pattern="[a-z0-9][a-z0-9_\\-]{0,63}" value="${esc(parsed.id)}"></label>
          <label><span class="field-label">Time limit (minutes, 0 = none)</span><input class="input" name="time_limit_min" type="number" min="0" step="1" value="${Number(s.time_limit_min) || 0}"></label>
        </div>
        <label><span class="field-label">Instructions (optional, shown before starting)</span>
          <textarea class="recall" name="instructions" rows="2">${esc(s.instructions || "")}</textarea></label>
        <div class="checks">
          <label><input type="checkbox" name="shuffle_questions" ${s.shuffle_questions ? "checked" : ""}> Shuffle question order per person</label>
          <label><input type="checkbox" name="show_score" ${s.show_score ? "checked" : ""}> Show the auto-checked score after submitting</label>
          <label><input type="checkbox" name="show_answers" ${s.show_answers ? "checked" : ""}> Show the right answers after submitting</label>
          <label><input type="checkbox" name="is_open" checked> Open now (visible to the team)</label>
        </div>
        <details class="paste"><summary class="muted small">Preview the questions</summary>
          <ol class="q-preview">${parsed.questions.map((q) => `<li>${ui.typeChip(q.type)} ${esc(q.question)}</li>`).join("")}</ol>
        </details>
        <div id="save-status"></div>
        <div class="actions"><button class="btn btn-primary btn-lg" type="submit">Save test</button></div>
      </form>`;
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function save(form) {
    const f = new FormData(form);
    const id = String(f.get("id")).trim();
    const status = document.getElementById("save-status");
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    try {
      if (await db.testExists(id)) {
        const n = (await db.submissions(id)).length;
        if (!confirm(`A test with id "${id}" exists${n ? ` and has ${plural(n, "answer")}` : ""}. Replace its questions and settings?` +
          (n ? "\n\nIts answers are kept, but if you changed the questions they may no longer line up. Use a new id for a new test." : ""))) {
          btn.disabled = false;
          return;
        }
      }
      await db.saveTest({
        id,
        title: String(f.get("title")).trim(),
        settings: {
          ...parsed.settings,
          time_limit_min: Math.max(0, Number(f.get("time_limit_min")) || 0),
          instructions: String(f.get("instructions") || "").trim(),
          shuffle_questions: f.has("shuffle_questions"),
          show_score: f.has("show_score"),
          show_answers: f.has("show_answers"),
        },
        questions: parsed.questions,
        is_open: f.has("is_open"),
        updated_at: new Date().toISOString(),
      });
      parsed = null;
      go("#/", `Saved "${id}". Copy its link and send it to the team.`);
    } catch (e) {
      btn.disabled = false;
      status.innerHTML = team.errorHtml(e);
    }
  }

  // ---------------------------------------------------------------- results
  let res = null; // { test, subs, mode }

  async function resultsView(id, mode = res?.test?.id === id ? res.mode : "person") {
    root.innerHTML = `<p class="muted">Loading…</p>`;
    let test, subs;
    try { [test, subs] = await Promise.all([db.getTest(id), db.submissions(id)]); }
    catch (e) { root.innerHTML = team.errorHtml(e); return; }
    if (!test) { root.innerHTML = ui.empty("Test not found", "It may have been deleted.", `<a class="btn" href="#/">Tests</a>`); return; }
    res = { test, subs, mode };
    renderResults();
  }

  const qOf = (id) => res.test.questions.find((q) => q.id === id);
  const itemsOf = (s) => (s.answers && s.answers.items) || {};

  function renderResults() {
    const { test, subs, mode } = res;
    const avg = subs.filter((s) => s.total).map((s) => s.score / s.total);
    root.innerHTML = `
      ${flashHtml()}
      <div class="page-head">
        <div>
          <a class="back" href="#/">← Tests</a>
          <h1>${esc(test.title)}</h1>
          <p class="lead">${plural(subs.length, "answer")}${avg.length ? ` · average auto-score ${Math.round(100 * avg.reduce((a, b) => a + b, 0) / avg.length)} %` : ""}
            · ${test.is_open ? "open" : "closed"}</p>
        </div>
        <div class="actions">
          <button class="btn" data-act="copy">Copy team link</button>
          <button class="btn" data-act="refresh">Refresh</button>
          <button class="btn" data-act="csv" ${subs.length ? "" : "disabled"}>Export CSV</button>
          <button class="btn" data-act="json" ${subs.length ? "" : "disabled"}>Export JSON</button>
        </div>
      </div>
      ${subs.length ? `
        <div class="view-toggle" role="tablist">
          <button class="${mode === "person" ? "on" : ""}" data-mode="person" role="tab" aria-selected="${mode === "person"}">By person</button>
          <button class="${mode === "question" ? "on" : ""}" data-mode="question" role="tab" aria-selected="${mode === "question"}">By question</button>
        </div>
        ${mode === "person" ? byPerson() : byQuestion()}`
      : ui.empty("No answers yet", "Answers show up here as soon as someone submits. Press Refresh to check.")}
      <p class="muted small team-foot">Auto-check is a hint: multiple choice, true/false, select-all and order are checked exactly;
        typed answers only if the question has keypoints. "check by hand" = nothing to compare against.</p>`;
  }

  function byPerson() {
    return `<div class="people">${res.subs.map((s) => {
      const items = itemsOf(s);
      const order = (s.answers && s.answers.order) || res.test.questions.map((q) => q.id);
      const qs = order.map(qOf).filter(Boolean);
      return `
        <details class="card person" data-sub="${esc(s.id)}">
          <summary>
            <span class="person-name">${esc(s.name)}</span>
            <span class="muted small">${team.fmtWhen(s.finished_at)} · took ${team.fmtDuration(new Date(s.finished_at) - new Date(s.started_at))}${s.timed_out ? ` · <span class="risk-bad">time ran out</span>` : ""}</span>
            <span class="person-score">${s.total ? `${s.score}/${s.total}` : "—"}</span>
          </summary>
          <ol class="person-answers">${qs.map((q) => `
            <li>
              <p class="miss-q">${esc(q.question)}</p>
              ${team.answerHtml(q, items[q.id])}
            </li>`).join("")}</ol>
          <div class="actions"><button class="btn btn-sm btn-ghost danger" data-act="del-sub">Delete this answer</button></div>
        </details>`;
    }).join("")}</div>`;
  }

  function byQuestion() {
    return `<ol class="by-question">${res.test.questions.map((q) => {
      const right = res.subs.filter((s) => App.cards.check(q, itemsOf(s)[q.id]) === true).length;
      const checkable = q.type !== "open" || (q.keypoints && q.keypoints.length);
      return `
        <li class="card pad">
          <div class="q-meta">${ui.typeChip(q.type)} ${checkable ? `<span class="muted small">${right} of ${res.subs.length} right</span>` : ""}</div>
          <p class="miss-q">${esc(q.question)}</p>
          <p class="small"><span class="label">Answer</span> ${esc(q.type === "multiple_choice" || q.type === "true_false" ? q.options[q.answer_index]
            : q.type === "order" ? q.steps.join(" → ")
            : q.type === "select_all" ? q.true_statements.join(" | ") : q.answer || "—")}</p>
          <table class="table bq-table">${res.subs.map((s) => {
            const a = itemsOf(s)[q.id];
            const text = team.answerText(q, a);
            return `<tr><td class="bq-name">${esc(s.name)}</td>
              <td>${text ? esc(text) : `<span class="muted">no answer</span>`}</td>
              <td class="num">${text ? team.autoTag(App.cards.check(q, a)) : ""}</td></tr>`;
          }).join("")}</table>
        </li>`;
    }).join("")}</ol>`;
  }

  function exportFile(kind) {
    const { test, subs } = res;
    let blob;
    if (kind === "json") {
      blob = new Blob([JSON.stringify({ test, submissions: subs }, null, 2)], { type: "application/json" });
    } else {
      const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const qs = test.questions;
      const head = ["name", "finished", "minutes", "auto score", "auto total", "timed out", ...qs.map((q, i) => `${i + 1}. ${q.question}`)];
      const rows = subs.map((s) => [
        s.name, s.finished_at, ((new Date(s.finished_at) - new Date(s.started_at)) / 60000).toFixed(1), s.score, s.total, s.timed_out ? "yes" : "",
        ...qs.map((q) => team.answerText(q, itemsOf(s)[q.id])),
      ]);
      blob = new Blob(["\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" });
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${test.id}-answers.${kind}`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function onResultsClick(e) {
    const t = e.target.closest("[data-act],[data-mode]");
    if (!t || !res) return;
    if (t.dataset.mode) { res.mode = t.dataset.mode; return renderResults(); }
    const act = t.dataset.act;
    if (act === "copy") return copy(teamLink(res.test.id), t);
    if (act === "refresh") return resultsView(res.test.id);
    if (act === "csv" || act === "json") return exportFile(act);
    if (act === "del-sub") {
      const el = t.closest("[data-sub]");
      const s = res.subs.find((x) => x.id === el.dataset.sub);
      if (!confirm(`Delete ${s.name}'s answer? This can't be undone.`)) return;
      try { await db.deleteSubmission(s.id); flash = `Deleted ${s.name}'s answer.`; resultsView(res.test.id); }
      catch (err) { alert(err.message); }
    }
  }

  // ---------------------------------------------------------------- events + router
  root.addEventListener("click", (e) => {
    const name = location.hash.replace(/^#\/?/, "").split("/")[0];
    if (name === "results") return onResultsClick(e);
    if (name === "upload") {
      if (e.target.closest("[data-act=parse-paste]")) preview(document.getElementById("paste").value, "");
      return;
    }
    onListClick(e);
  });
  root.addEventListener("change", (e) => { if (e.target.id === "file") readFile(e.target.files[0]); });
  root.addEventListener("submit", (e) => { if (e.target.dataset.act === "save") { e.preventDefault(); save(e.target); } });
  root.addEventListener("dragover", (e) => {
    const z = e.target.closest?.("#drop-file");
    if (z) { e.preventDefault(); z.classList.add("is-over"); }
  });
  root.addEventListener("dragleave", (e) => e.target.closest?.("#drop-file")?.classList.remove("is-over"));
  root.addEventListener("drop", (e) => {
    const z = e.target.closest?.("#drop-file");
    if (!z) return;
    e.preventDefault();
    z.classList.remove("is-over");
    readFile(e.dataTransfer.files[0]);
  });

  function route() {
    if (!db.connection) { root.innerHTML = team.setupHtml(); team.bindSetup(root); return; }
    const [name, id] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    window.scrollTo(0, 0);
    if (name === "upload") uploadView();
    else if (name === "results" && id) resultsView(id);
    else listView();
  }
  window.addEventListener("hashchange", route);
  route();
})();
