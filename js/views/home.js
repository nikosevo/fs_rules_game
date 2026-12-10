// Home: quick actions + grid of rule-section cards grouped by chapter.
(function () {
  const { bank, store, ui, util, sets, session } = App;
  const { esc, link, plural, pct } = util;

  let filter = "";

  function sectionCard(sec) {
    const sum = store.summary(sec.qids);
    const crit = bank.countBy(sec.qids, "criticality").critical || 0;
    const hay = `${sec.id} ${sec.title} ${sec.chapterTitle}`.toLowerCase();
    return `
      <a class="card sec-card" href="${link("setup", "section", sec.id)}" data-hay="${esc(hay)}">
        <div class="sec-top">
          <span class="sec-ref">${esc(sec.id)}</span>
          ${sum.missed ? `<span class="sec-miss" title="Missed last time">${sum.missed} missed</span>` : ""}
        </div>
        <h3>${esc(sec.title)}</h3>
        <p class="sec-meta">${plural(sec.qids.length, "question")}${crit ? ` · ${crit} critical` : ""}</p>
        ${ui.masteryBar(sum, { thin: true })}
      </a>`;
  }

  function chapterBlock(ch) {
    const sum = store.summary(ch.qids);
    return `
      <section class="chapter" data-chapter>
        <header class="chapter-head">
          <div>
            <span class="chapter-ref">${esc(ch.id)}</span>
            <h2>${esc(ch.title)}</h2>
          </div>
          <div class="chapter-side">
            <span class="muted">${plural(ch.qids.length, "question")} · ${pct(sum.mastered, sum.n)}% mastered</span>
            ${ch.sections.length > 1 ? `<a class="btn btn-ghost btn-sm" href="${link("setup", "chapter", ch.id)}">Test whole chapter →</a>` : ""}
          </div>
        </header>
        <div class="grid">${ch.sections.map(sectionCard).join("")}</div>
      </section>`;
  }

  function quickActions() {
    const active = store.state.active;
    const missed = store.missedIds().length;
    const total = store.summary(bank.questions.map((q) => q.id));
    const actions = [];

    const activeDaily = session.isDaily(active) && active.day === store.dayKey();
    actions.push(dailyCard(activeDaily && active));
    if (active && !activeDaily) {
      actions.push(`
        <a class="qa" href="#/play">
          <span class="qa-eyebrow">Resume</span>
          <strong>${esc(active.title)}</strong>
          <span class="qa-sub">Question ${active.i + 1} of ${active.qids.length}</span>
        </a>`);
    }
    actions.push(`
      <a class="qa" href="${missed ? link("setup", "special", "mistakes") : "#/review"}">
        <span class="qa-eyebrow">Try again</span>
        <strong>${missed ? plural(missed, "miss", "misses") : "No misses yet"}</strong>
        <span class="qa-sub">${missed ? "Clear them by answering right" : "Wrong answers land here"}</span>
      </a>`);
    actions.push(`
      <a class="qa" href="${link("setup", "level", "critical")}">
        <span class="qa-eyebrow">Must know</span>
        <strong>Critical sprint</strong>
        <span class="qa-sub">${bank.questions.filter((q) => q.criticality === "critical").length} safety-relevant questions</span>
      </a>`);

    return `
      <section class="hero">
        <div class="hero-text">
          <p class="eyebrow">${esc(bank.shortTitle)}</p>
          <h1>Know the rules cold.</h1>
          <p class="lead">${bank.questions.length} questions across ${bank.sections.length} rule sections.
            You've mastered <strong>${total.mastered}</strong>, ${total.unseen === total.n ? "and haven't started yet" : `with <strong>${total.unseen}</strong> still new`}.</p>
          ${ui.masteryBar(total)}
          ${ui.masteryLegend()}
        </div>
        <div class="qa-grid">${actions.join("")}</div>
      </section>
      ${riskBanner()}`;
  }

  function dailyCard(activeDaily) {
    const streak = store.dailyStreak();
    const done = store.dailyDoneToday();
    const eyebrow = `Daily training${streak ? ` · ${streak}-day streak` : ""}`;
    if (activeDaily) {
      return `
        <a class="qa qa-primary qa-daily" href="#/daily">
          <span class="qa-eyebrow">${eyebrow}</span>
          <strong>Resume today's session</strong>
          <span class="qa-sub">Question ${activeDaily.i + 1} of ${activeDaily.qids.length}</span>
        </a>`;
    }
    const plan = sets.dailyPlan();
    const parts = [
      [plan.risk.length, "at risk"], [plan.missed.length, "missed"], [plan.due.length, "due"], [plan.fresh.length, "new"],
    ].filter(([n]) => n).map(([n, w]) => `${n} ${w}`).join(" · ");
    return `
      <a class="qa qa-primary qa-daily" href="#/daily">
        <span class="qa-eyebrow">${eyebrow}${done ? " · done today ✓" : ""}</span>
        <strong>${done ? "Go again" : "Start"}: ${plural(plan.qids.length, "question")} · ~${plan.minutes} min</strong>
        <span class="qa-sub">${parts || "Nothing due"}</span>
      </a>`;
  }

  function riskBanner() {
    const ids = store.riskIds();
    if (!ids.length) return "";
    return `
      <a class="risk-banner" href="#/review">
        <span class="risk-icon" aria-hidden="true">!</span>
        <span><strong>${plural(ids.length, "critical question")} at risk.</strong>
          You keep missing ${ids.length === 1 ? "it" : "them"}. ${ids.length === 1 ? "It goes" : "They go"} first in every daily training until you get ${ids.length === 1 ? "it" : "each"} right twice in a row.</span>
        <span class="risk-link">See ${ids.length === 1 ? "it" : "them"} →</span>
      </a>`;
  }

  function applyFilter(root) {
    const f = filter.trim().toLowerCase();
    let shown = 0;
    root.querySelectorAll("[data-chapter]").forEach((ch) => {
      let any = false;
      ch.querySelectorAll(".sec-card").forEach((card) => {
        const hit = !f || card.dataset.hay.includes(f);
        card.hidden = !hit;
        if (hit) { any = true; shown++; }
      });
      ch.hidden = !any;
    });
    root.querySelector("#no-results").hidden = shown > 0;
  }

  App.views.home = {
    render(root) {
      root.innerHTML = `
        ${quickActions()}
        <div class="toolbar">
          <h2 class="toolbar-title">Rule sections</h2>
          <input id="sec-filter" class="search" type="search" placeholder="Filter: EV 6, IMD, pre-charge…"
                 value="${esc(filter)}" autocomplete="off" aria-label="Filter rule sections">
        </div>
        ${bank.chapters.map(chapterBlock).join("")}
        <p id="no-results" class="muted center" hidden>No section matches that filter.</p>`;

      const input = root.querySelector("#sec-filter");
      input.addEventListener("input", () => { filter = input.value; applyFilter(root); });
      applyFilter(root);
    },
  };
})();
