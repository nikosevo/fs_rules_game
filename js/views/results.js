// Results screen for a finished session.
(function () {
  const { bank, store, ui, util } = App;
  const { esc, link, pct } = util;

  function missedItem(id, ans) {
    const q = bank.get(id);
    const cards = q.type === "select_all" || q.type === "order";
    const yours = q.type === "open"
      ? (ans?.text ? `You wrote: “${esc(ans.text)}”` : "No answer typed")
      : cards ? ""
      : `You said: ${esc(q.options[ans?.choice] ?? "—")}`;
    const checklist = q.type === "open" && ans?.text !== undefined ? ui.keypoints(App.grader.grade(q, ans.text || ""))
      : q.type === "select_all" && ans?.shown ? ui.selectReview(q, ans)
      : q.type === "order" && ans?.seq ? ui.orderReview(q, ans)
      : "";
    const right = q.options ? q.options[q.answer_index] : q.answer;
    return `
      <li class="miss">
        <div class="miss-head">${ui.critChip(q.criticality)} <span class="q-section">${esc(q.section)} · ${esc(q.section_title)}</span></div>
        <p class="miss-q">${esc(q.question)}</p>
        ${yours ? `<p class="miss-yours">${yours}</p>` : ""}
        ${checklist}
        <p class="miss-right"><span class="label">Answer</span> ${esc(right)}</p>
        ${q.explanation ? `<p class="muted small">${esc(q.explanation)}</p>` : ""}
        <p class="fb-rules">See ${ui.rules(q)}</p>
      </li>`;
  }

  function riskList(ids) {
    return `<ul class="risk-list">${ids.map((id) => {
      const q = bank.get(id);
      return `<li><span class="rule-ref">${esc(q.rules[0])}</span> ${esc(q.question)}</li>`;
    }).join("")}</ul>`;
  }

  // What this session changed about your at-risk questions.
  function riskSummary(s) {
    const r = s.risk;
    if (!r || !(r.cleared.length || r.added.length || r.still.length)) return "";
    return `
      <section class="card pad risk-card">
        <h3 class="card-title">At-risk questions</h3>
        ${r.cleared.length ? `<p class="risk-ok">✓ ${util.plural(r.cleared.length, "question")} cleared: right twice in a row.</p>${riskList(r.cleared)}` : ""}
        ${r.added.length ? `<p class="risk-bad">⚠ ${util.plural(r.added.length, "new question")} at risk: critical and missed ${store.RISK.wrongInARow}× in a row or more often than not.</p>${riskList(r.added)}` : ""}
        ${r.still.length ? `<p class="muted">${util.plural(r.still.length, "question")} still at risk. ${r.still.length === 1 ? "It stays" : "They stay"} first in your daily training.</p>` : ""}
      </section>`;
  }

  App.views.results = {
    render(root, [id]) {
      const s = store.sessionById(id);
      if (!s) {
        root.innerHTML = ui.empty("Results not found", "This session isn't in your history.", `<a class="btn" href="#/">Home</a>`);
        return;
      }
      const p = pct(s.correct, s.total);
      const [headline, sub] = ui.verdict(p);
      const retryHref = s.daily ? "#/daily" : link("setup", s.kind, s.setId);

      root.innerHTML = `
        <div class="results">
          <section class="card result-card">
            ${ui.scoreRing(s.correct, s.total)}
            <div class="result-text">
              <p class="eyebrow">${esc(s.eyebrow)} · ${esc(s.title)}${s.daily && store.dailyStreak() ? ` · ${store.dailyStreak()}-day streak` : ""}</p>
              <h1>${esc(headline)}</h1>
              <p class="lead">${esc(sub)}</p>
              ${s.total < s.planned ? `<p class="muted small">Ended early: ${s.total} of ${s.planned} answered.</p>` : ""}
              <div class="level-breakdown">
                ${bank.levels.filter((l) => s.byLevel[l]).map((l) => {
                  const b = s.byLevel[l];
                  return `<div class="lb">${ui.critChip(l)}<strong>${b.correct}/${b.total}</strong></div>`;
                }).join("")}
              </div>
              <div class="actions">
                ${s.missed.length ? `<a class="btn btn-primary" href="${link("setup", "ids", s.missed.join(","))}">Retry ${s.missed.length} missed</a>` : ""}
                <a class="btn" href="${retryHref}">${s.daily ? "New daily session" : "Run this test again"}</a>
                <a class="btn btn-ghost" href="#/">Home</a>
              </div>
            </div>
          </section>

          ${riskSummary(s)}

          ${s.missed.length ? `
            <h2 class="section-title">What you missed</h2>
            <ul class="miss-list">${s.missed.map((qid) => missedItem(qid, s.answers?.[qid])).join("")}</ul>`
          : `<p class="muted center nothing-missed">Nothing missed. Go do a harder set.</p>`}
        </div>`;
    },
  };
})();
