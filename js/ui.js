// Reusable UI fragments (return HTML strings).
(function () {
  const { esc, pct, plural, critLabel, typeLabel } = App.util;

  const STATES = [
    ["mastered", "Mastered", "right twice in a row"],
    ["learning", "Learning", "right last time"],
    ["missed", "Missed", "wrong last time"],
    ["unseen", "New", "not answered yet"],
  ];

  App.ui = {
    STATES,

    // Thin segmented bar: mastered / learning / missed / new.
    masteryBar(sum, { thin = false } = {}) {
      const label = STATES.map(([k, name]) => `${name} ${sum[k]}`).join(", ");
      const parts = STATES
        .filter(([k]) => sum[k] > 0)
        .map(([k, name]) =>
          `<span class="mb-part mb-${k}" style="flex:${sum[k]}" title="${name}: ${sum[k]} of ${sum.n}"></span>`)
        .join("");
      return `<div class="mbar${thin ? " thin" : ""}" role="img" aria-label="${esc(label)}">${parts}</div>`;
    },

    masteryLegend() {
      return `<div class="legend">${STATES.map(([k, name, hint]) =>
        `<span class="legend-item" title="${hint}"><i class="dot mb-${k}"></i>${name}</span>`).join("")}</div>`;
    },

    critChip(level) {
      return `<span class="chip crit-${esc(level)}">${esc(critLabel(level))}</span>`;
    },

    // "At risk" chip, with the wrong-in-a-row count when there is one.
    riskChip(id) {
      if (!App.store.isRisk(id)) return "";
      const n = App.store.wrongStreak(id);
      return `<span class="chip chip-risk" title="A critical question you keep missing">⚠ At risk${n >= 2 ? ` · missed ${n}× in a row` : ""}</span>`;
    },

    typeChip(type) {
      return `<span class="chip chip-quiet">${esc(typeLabel(type))}</span>`;
    },

    rules(q) {
      return q.rules.map((r) => `<span class="rule-ref">${esc(r)}</span>`).join(" ");
    },

    // Score -> verdict. The last one is from the original wireframe.
    verdict(p) {
      if (p === 100) return ["Flawless.", "Scrutineers would let you through without a second look."];
      if (p >= 90) return ["Scrutineering ready.", "Clean up the last few and you're there."];
      if (p >= 75) return ["Solid.", "A couple of sparks left; retry the misses."];
      if (p >= 50) return ["Halfway charged.", "The rules are getting in. Run the misses again."];
      return ["You kinda suck actually.", "That's what this is for. Hit retry and go again."];
    },

    scoreRing(correct, total) {
      const p = pct(correct, total);
      const r = 52, c = 2 * Math.PI * r;
      const tone = p >= 75 ? "good" : p >= 50 ? "mid" : "bad";
      return `
        <div class="ring ring-${tone}">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle class="ring-track" cx="60" cy="60" r="${r}"/>
            <circle class="ring-fill" cx="60" cy="60" r="${r}"
              stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/>
          </svg>
          <div class="ring-label"><strong>${correct}<span>/${total}</span></strong><em>${p}%</em></div>
        </div>`;
    },

    // Key-point checklist for a graded recall answer (g = App.grader.grade(...)).
    keypoints(g) {
      if (!g.points.length) return "";
      const MARK = { hit: ["✓", "Hit"], partial: ["~", "Close enough: counts as correct"], miss: ["✕", "Missing"] };
      return `
        <div class="kp">
          <div class="kp-head">
            <span class="label">Key points</span>
            <span class="kp-verdict ${g.passed ? "kp-right" : "kp-wrong"}">
              ${g.passed ? "✓ Correct" : "✕ Not quite"} · ${g.requiredHit} of ${g.required}</span>
          </div>
          <ul>${g.points.map((p) => {
            const [icon, word] = MARK[p.status];
            return `<li class="kp-${p.status}">
              <span class="kp-icon" title="${word}" aria-label="${word}">${icon}</span>
              <span>${esc(p.label)}${p.optional ? ` <em class="muted small">(optional)</em>` : ""}</span></li>`;
          }).join("")}</ul>
        </div>`;
    },

    // select_all answer, marked: what you ticked against what is true.
    selectReview(q, a) {
      const picked = new Set(a.picked || []);
      const missed = a.shown.filter((r) => r[0] === "t" && !picked.has(r)).length;
      const wrong = [...picked].filter((r) => r[0] !== "t").length;
      return `
        <div class="kp">
          <div class="kp-head">
            <span class="label">Your picks</span>
            <span class="kp-verdict ${a.correct ? "kp-right" : "kp-wrong"}">${a.correct ? "✓ Correct" :
              `✕ Not quite · ${[missed && `${missed} true missed`, wrong && `${wrong} false ticked`].filter(Boolean).join(", ")}`}</span>
          </div>
          <ul class="marks">${a.shown.map((r) => {
            const truth = r[0] === "t", on = picked.has(r);
            const [cls, icon, note] = on && truth ? ["mk-ok", "✓", "true"]
              : on ? ["mk-bad", "✕", "false, but you ticked it"]
              : truth ? ["mk-miss", "!", "true, you missed it"]
              : ["mk-dim", "·", "false"];
            return `<li class="${cls}"><span class="kp-icon" aria-hidden="true">${icon}</span>
              <span>${esc(App.cards.card(q, r))} <em class="mk-note">${note}</em></span></li>`;
          }).join("")}</ul>
        </div>`;
    },

    // order answer: your sequence, marked, then the correct one.
    orderReview(q, a) {
      const seq = a.seq || [];
      const left = q.steps.map((_, i) => "s" + i).filter((r) => !seq.includes(r)).length;
      return `
        <div class="kp">
          <div class="kp-head">
            <span class="label">Your order</span>
            <span class="kp-verdict ${a.correct ? "kp-right" : "kp-wrong"}">${a.correct ? "✓ Correct" : "✕ Not quite"}</span>
          </div>
          ${seq.length ? `<ol class="marks">${seq.map((r, i) => {
            const n = Number(r.slice(1));
            const [cls, icon, note] = r === "s" + i ? ["mk-ok", "✓", ""]
              : r[0] === "s" ? ["mk-bad", "✕", `belongs at #${n + 1}`]
              : ["mk-bad", "✕", "not a real step"];
            return `<li class="${cls}"><span class="kp-icon" aria-hidden="true">${icon}</span>
              <span><b class="mk-num">${i + 1}.</b> ${esc(App.cards.card(q, r))}${note ? ` <em class="mk-note">${note}</em>` : ""}</span></li>`;
          }).join("")}</ol>` : `<p class="muted small">No steps placed.</p>`}
          ${left ? `<p class="mk-left">${plural(left, "real step")} left out.</p>` : ""}
          ${a.correct ? "" : `<span class="label kp-sub">Correct order</span>
          <ol class="marks">${q.steps.map((t, i) => `<li class="mk-ok"><span class="kp-icon" aria-hidden="true">${i + 1}</span><span>${esc(t)}</span></li>`).join("")}</ol>`}
        </div>`;
    },

    empty(title, body, action = "") {
      return `<div class="empty"><h2>${esc(title)}</h2><p>${esc(body)}</p>${action}</div>`;
    },
  };
})();
