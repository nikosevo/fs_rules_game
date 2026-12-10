// Stats: where you're strong, where you're weak, history, and progress file import/export.
// First version; see PROGRESS.md for what's planned next.
(function () {
  const { bank, store, ui, util } = App;
  const { esc, link, pct, plural } = util;
  const MIN_ATTEMPTS = 3; // a section needs this many answers before it's ranked

  function tile(label, value, sub) {
    return `<div class="card tile"><span class="tile-label">${label}</span><strong class="tile-value">${value}</strong><span class="muted small">${sub}</span></div>`;
  }

  function sectionRank(dir, exclude = new Set()) {
    const rows = bank.sections
      .map((s) => ({ s, sum: store.summary(s.qids) }))
      .filter((r) => r.sum.attempts >= MIN_ATTEMPTS && !exclude.has(r.s.id) &&
        (dir > 0 ? r.sum.accuracy < 1 : r.sum.accuracy >= 0.5)) // weak: not perfect; strong: at least half right
      .sort((a, b) => dir * (a.sum.accuracy - b.sum.accuracy) || b.sum.attempts - a.sum.attempts)
      .slice(0, 5);
    sectionRank.last = new Set(rows.map((r) => r.s.id));
    if (!rows.length) return `<p class="muted small">Answer at least ${MIN_ATTEMPTS} questions in a section to rank it.</p>`;
    return `<ol class="rank">${rows.map(({ s, sum }) => `
      <li><a href="${link("setup", "section", s.id)}">
        <span class="sec-ref">${esc(s.id)}</span><span class="rank-title">${esc(s.title)}</span>
        <strong>${pct(sum.right, sum.attempts)}%</strong></a></li>`).join("")}</ol>`;
  }

  // Questions you've got wrong most, worst current wrong-streak first.
  function mostMissed() {
    const rows = bank.questions
      .map((q) => ({ q, r: store.record(q.id) }))
      .filter(({ r }) => r && r.wrong >= 2)
      .sort((a, b) => (b.r.wrongStreak || 0) - (a.r.wrongStreak || 0) || b.r.wrong - a.r.wrong)
      .slice(0, 12);
    if (!rows.length) return `<p class="muted small">Questions you miss twice or more show up here.</p>`;
    return `<table class="table">
      <thead><tr><th>Question</th><th class="num">Wrong in a row</th><th class="num">Wrong total</th><th class="num">Accuracy</th></tr></thead>
      <tbody>${rows.map(({ q, r }) => `<tr>
        <td>${ui.critChip(q.criticality)} ${ui.riskChip(q.id)} <span class="rule-ref">${esc(q.rules[0])}</span> ${esc(q.question)}</td>
        <td class="num${(r.wrongStreak || 0) >= 2 ? " streak-bad" : ""}">${r.wrongStreak || 0}</td>
        <td class="num">${r.wrong}/${r.seen}</td>
        <td class="num">${pct(r.right, r.seen)}%</td></tr>`).join("")}</tbody></table>`;
  }

  App.views.stats = {
    render(root) {
      const all = store.summary(bank.questions.map((q) => q.id));
      const sessions = store.state.sessions;
      const seen = all.n - all.unseen;

      root.innerHTML = `
        <div class="page-head">
          <div>
            <p class="eyebrow">Stats</p>
            <h1>Where you stand</h1>
          </div>
        </div>

        <div class="tiles">
          ${tile("Seen", `${seen}<span>/${all.n}</span>`, `${pct(seen, all.n)}% of the bank`)}
          ${tile("Mastered", all.mastered, "right twice in a row")}
          ${tile("Accuracy", all.accuracy === null ? "—" : pct(all.right, all.attempts) + "%", plural(all.attempts, "answer"))}
          ${tile("At risk", store.riskIds().length, `critical, missed ${store.RISK.wrongInARow}× in a row`)}
          ${tile("Daily streak", store.dailyStreak(), store.dailyDoneToday() ? "done today ✓" : "days in a row")}
        </div>

        <div class="card pad">
          <div class="card-head"><h3 class="card-title">Most missed</h3>
            <span class="muted small">${plural(store.state.log.length, "answer")} logged · ${plural(sessions.length, "test")} finished</span></div>
          ${mostMissed()}
        </div>

        <div class="two-col">
          <div class="card pad"><h3 class="card-title">Weakest sections</h3>${sectionRank(1)}</div>
          <div class="card pad"><h3 class="card-title">Strongest sections</h3>${sectionRank(-1, sectionRank.last)}</div>
        </div>

        <div class="card pad">
          <div class="card-head"><h3 class="card-title">By chapter</h3>${ui.masteryLegend()}</div>
          <table class="table">
            <thead><tr><th>Chapter</th><th class="w-bar">Mastery</th><th class="num">Mastered</th><th class="num">Missed</th><th class="num">Accuracy</th></tr></thead>
            <tbody>${bank.chapters.map((c) => {
              const s = store.summary(c.qids);
              return `<tr>
                <td><a href="${link("setup", "chapter", c.id)}"><span class="sec-ref">${esc(c.id)}</span> ${esc(c.title)}</a></td>
                <td>${ui.masteryBar(s, { thin: true })}</td>
                <td class="num">${s.mastered}/${s.n}</td>
                <td class="num">${s.missed || "—"}</td>
                <td class="num">${s.attempts ? pct(s.right, s.attempts) + "%" : "—"}</td></tr>`;
            }).join("")}</tbody>
          </table>
        </div>

        <div class="card pad">
          <h3 class="card-title">Recent tests</h3>
          ${sessions.length ? `<table class="table">
            <thead><tr><th>Test</th><th class="num">Score</th><th class="num">When</th></tr></thead>
            <tbody>${sessions.slice(0, 15).map((s) => `<tr>
              <td><a href="#/results/${esc(s.id)}"><span class="muted">${esc(s.eyebrow)}</span> ${esc(s.title)}</a></td>
              <td class="num">${s.correct}/${s.total} · ${pct(s.correct, s.total)}%</td>
              <td class="num muted">${util.timeAgo(s.finishedAt)}</td></tr>`).join("")}</tbody></table>`
          : `<p class="muted small">Finish a test and it shows up here.</p>`}
        </div>

        <div class="card pad">
          <h3 class="card-title">Progress file</h3>
          <p class="muted small">Progress is saved in this browser automatically. Export it to back it up or move it to another browser or computer.</p>
          <div class="actions">
            <button class="btn" data-act="export">Export progress (.json)</button>
            <label class="btn">Import progress<input type="file" accept=".json,application/json" data-act="import" hidden></label>
            <button class="btn btn-ghost danger" data-act="reset">Reset everything</button>
          </div>
        </div>`;

      root.querySelector('[data-act="export"]').onclick = () => store.exportFile();
      root.querySelector('[data-act="reset"]').onclick = () => {
        if (confirm("Delete all progress, history and flags? Export first if you want a backup.")) {
          store.reset(); App.refresh();
        }
      };
      root.querySelector('[data-act="import"]').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          if (confirm("Replace your current progress with this file?")) { store.importText(text); App.refresh(); }
        } catch (err) {
          alert("Import failed: " + err.message);
        }
      };
    },
  };
})();
