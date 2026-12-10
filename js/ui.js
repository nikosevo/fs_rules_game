// Reusable UI fragments (return HTML strings).
(function () {
  const { esc, pct, critLabel, typeLabel } = App.util;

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
      const MARK = { hit: ["✓", "Hit"], partial: ["~", "Partly"], miss: ["✕", "Missing"] };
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

    empty(title, body, action = "") {
      return `<div class="empty"><h2>${esc(title)}</h2><p>${esc(body)}</p>${action}</div>`;
    },
  };
})();
