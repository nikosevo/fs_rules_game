// "Try again": every question currently missed, grouped by section, plus flagged ones.
(function () {
  const { bank, store, ui, util } = App;
  const { esc, link, plural } = util;

  function grouped(ids) {
    const bySec = new Map();
    for (const id of ids) {
      const q = bank.get(id);
      if (!bySec.has(q.section)) bySec.set(q.section, []);
      bySec.get(q.section).push(q);
    }
    return [...bySec.entries()].map(([sec, qs]) => `
      <div class="rv-group">
        <h3><span class="sec-ref">${esc(sec)}</span> ${esc(qs[0].section_title)}
          <span class="muted small">${plural(qs.length, "question")}</span></h3>
        <ul class="rv-list">
          ${qs.map((q) => `
            <li>
              ${ui.critChip(q.criticality)}
              <span>${esc(q.question)}${store.wrongStreak(q.id) >= 2 ? ` <span class="streak-bad">missed ${store.wrongStreak(q.id)}× in a row</span>` : ""}</span>
              <span class="muted small nowrap">${esc(q.rules[0])}</span>
            </li>`).join("")}
        </ul>
      </div>`).join("");
  }

  App.views.review = {
    render(root) {
      const risk = store.riskIds();
      const missed = store.missedIds().filter((id) => !store.isRisk(id));
      const flagged = store.flaggedIds();

      root.innerHTML = `
        ${risk.length ? `
        <div class="page-head">
          <div>
            <p class="eyebrow risk-eyebrow">⚠ At risk</p>
            <h1>Critical questions you keep missing</h1>
            <p class="lead">Missed ${store.RISK.wrongInARow}× in a row, or wrong more often than right. They go first in every daily training and leave this list once you get them right twice in a row.</p>
          </div>
          <a class="btn btn-primary btn-lg" href="${link("setup", "ids", risk.join(","))}">Drill ${risk.length} now →</a>
        </div>
        ${grouped(risk)}
        <div class="page-head sub"><div><h2>Other misses</h2></div>
          ${missed.length ? `<a class="btn" href="${link("setup", "ids", missed.join(","))}">Retry ${missed.length}</a>` : ""}</div>` : ""}
        <div class="page-head"${risk.length ? " hidden" : ""}>
          <div>
            <p class="eyebrow">Try again</p>
            <h1>Your misses</h1>
            <p class="lead">A question stays here until you answer it right. Get it right twice in a row and it counts as mastered.</p>
          </div>
          ${missed.length ? `<a class="btn btn-primary btn-lg" href="${link("setup", "special", "mistakes")}">Retry ${missed.length} →</a>` : ""}
        </div>
        ${missed.length ? grouped(missed)
          : risk.length ? `<p class="muted">No other misses.</p>`
          : ui.empty("Nothing to retry", "Questions you get wrong land here automatically.", `<a class="btn btn-primary" href="#/daily">Start daily training</a>`)}

        <div class="page-head sub">
          <div>
            <h2>Flagged</h2>
            <p class="muted">Press F during a test to flag a question you want to look at again.</p>
          </div>
          ${flagged.length ? `<a class="btn" href="${link("setup", "special", "flagged")}">Test ${flagged.length} flagged</a>` : ""}
        </div>
        ${flagged.length ? grouped(flagged) : `<p class="muted">No flagged questions.</p>`}`;
    },
  };
})();
