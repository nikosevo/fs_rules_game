// Test setup: shows what's in the set and lets you pick length / filters / mode.
(function () {
  const { bank, store, ui, util, sets, session } = App;
  const { esc, plural } = util;

  function seg(name, value, options) {
    return `
      <div class="seg" role="radiogroup" aria-label="${esc(name)}">
        ${options.map(([v, label, disabled]) => `
          <label class="seg-opt${disabled ? " disabled" : ""}">
            <input type="radio" name="${name}" value="${v}" ${v === value ? "checked" : ""} ${disabled ? "disabled" : ""}>
            <span>${label}</span>
          </label>`).join("")}
      </div>`;
  }

  App.views.setup = {
    render(root, [kind, id]) {
      const set = sets.resolve(kind, id || "");
      if (!set) {
        root.innerHTML = ui.empty("Test not found", "That test doesn't exist.", `<a class="btn" href="#/">Home</a>`);
        return;
      }
      if (!set.qids.length) {
        const msg = id === "mistakes" ? "No misses right now. Answer some questions wrong and they'll show up here."
          : id === "flagged" ? "Flag questions during a test (press F) to collect them here."
          : "This set has no questions.";
        root.innerHTML = ui.empty(set.title, msg, `<a class="btn" href="#/">Back home</a>`);
        return;
      }

      const st = store.state.settings;
      const n = set.qids.length;
      const nCrit = set.qids.filter((qid) => bank.get(qid).criticality === "critical").length;
      const sum = store.summary(set.qids);
      const byType = bank.countBy(set.qids, "type");
      const byLevel = bank.countBy(set.qids, "criticality");
      const length = st.length !== "all" && Number(st.length) >= n ? "all" : st.length;

      root.innerHTML = `
        <div class="setup">
          <a class="back" href="#/">← All sections</a>
          <p class="eyebrow">${esc(set.eyebrow)}</p>
          <h1>${esc(set.title)}</h1>
          <p class="lead">${esc(set.desc)}</p>

          <div class="setup-grid">
            <div class="card pad">
              <h3 class="card-title">In this set</h3>
              <div class="kv"><span>Questions</span><strong>${n}</strong></div>
              ${bank.levels.filter((l) => byLevel[l]).map((l) =>
                `<div class="kv"><span>${ui.critChip(l)}</span><strong>${byLevel[l]}</strong></div>`).join("")}
              <div class="kv-sep"></div>
              ${Object.entries(byType).map(([t, c]) =>
                `<div class="kv"><span>${esc(util.typeLabel(t))}</span><strong>${c}</strong></div>`).join("")}
              <div class="kv-sep"></div>
              <h3 class="card-title">Your progress here</h3>
              ${ui.masteryBar(sum)}
              ${ui.masteryLegend()}
              <p class="muted small">${sum.mastered} mastered · ${sum.missed} missed · ${sum.unseen} new</p>
            </div>

            <form class="card pad setup-form" id="setup-form">
              <div class="field">
                <span class="field-label">Length</span>
                ${seg("length", length, [["10", "10", n <= 10], ["20", "20", n <= 20], ["all", `All ${n}`]])}
              </div>
              <div class="field">
                <span class="field-label">Questions</span>
                ${seg("level", nCrit && nCrit < n ? st.level : "all", [["all", "All levels"], ["critical", `Critical only (${nCrit})`, !nCrit || nCrit === n]])}
              </div>
              ${set.keepOrder ? "" : `
              <div class="field">
                <span class="field-label">Order</span>
                ${seg("order", st.order, [["shuffle", "Shuffled"], ["rule", "Rule order"]])}
              </div>`}
              <div class="field">
                <span class="field-label">Feedback</span>
                ${seg("feedback", st.feedback, [["instant", "After each question"], ["exam", "Exam: only at the end"]])}
              </div>
              <button class="btn btn-primary btn-lg" type="submit">Start test</button>
              ${store.state.active ? `<p class="muted small">Starting replaces your unfinished test “${esc(store.state.active.title)}”.</p>` : ""}
            </form>
          </div>
        </div>`;

      root.querySelector("#setup-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const opts = {
          length: f.get("length") || "all",
          level: f.get("level") || "all",
          order: f.get("order") || "shuffle",
          feedback: f.get("feedback") || "instant",
        };
        // Only remember choices that weren't forced by a small set.
        store.setSettings({
          order: opts.order,
          feedback: opts.feedback,
          ...(n > 20 ? { length: opts.length } : {}),
          ...(nCrit && nCrit < n ? { level: opts.level } : {}),
        });
        session.start(set, opts);
        location.hash = "#/play";
      });
    },
  };
})();
