// Team tests: pieces shared by team.html (take a test) and leader.html (upload + results).
(function () {
  const { esc } = App.util;

  // Same light/dark choice as the drill app.
  try {
    const t = JSON.parse(localStorage.getItem("fsrules.progress.v1") || "{}").theme;
    if (t) document.documentElement.dataset.theme = t;
  } catch {}

  // ---- the test file -------------------------------------------------------
  const DEFAULTS = {
    time_limit_min: 0,          // 0 = no limit; when time is up the test submits itself
    shuffle_questions: false,   // each person gets the questions in a different order
    show_score: false,          // show the auto-checked score right after submitting
    show_answers: false,        // show the right answers right after submitting
    instructions: "",           // shown before the test starts
  };
  const settingsOf = (t) => ({ ...DEFAULTS, ...((t && t.settings) || {}) });

  const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "test";

  // Accepts { title, settings, questions } (a drill question bank works too) or a bare array of questions.
  function parseTestFile(text, filename = "") {
    const errors = [], warnings = [];
    let data;
    try { data = JSON.parse(text); } catch (e) { return { errors: [`Not valid JSON: ${e.message}`], warnings }; }
    if (Array.isArray(data)) data = { questions: data };
    if (!data || !Array.isArray(data.questions)) return { errors: ["No \"questions\" list found."], warnings };
    const title = data.title || filename.replace(/\.json$/i, "") || "Untitled test";
    const settings = { ...DEFAULTS, ...(data.settings || {}) };
    const questions = data.questions.map((q, i) => (q && typeof q === "object" && !q.id ? { ...q, id: "q" + (i + 1) } : q));
    const seen = new Set();
    questions.forEach((q, i) => {
      const p = App.cards.problems(q);
      if (p) errors.push(`Question ${i + 1}${q && q.id ? ` (${q.id})` : ""}: ${p}`);
      else if (seen.has(q.id)) errors.push(`Question ${i + 1}: duplicate id "${q.id}"`);
      else seen.add(q.id);
    });
    if (!questions.length) errors.push("The test has no questions.");
    const handChecked = questions.filter((q) => q && q.type === "open" && !(q.keypoints && q.keypoints.length)).length;
    if (handChecked) warnings.push(`${handChecked} typed question(s) have no keypoints: you'll check those by hand.`);
    if (!(Number(settings.time_limit_min) >= 0)) errors.push("settings.time_limit_min must be a number of minutes (0 = no limit).");
    return { title, settings, questions, errors, warnings, id: slug(data.id || title) };
  }

  // ---- showing an answer ---------------------------------------------------
  // Plain text, for CSV export.
  function answerText(q, a) {
    if (!a) return "";
    switch (q.type) {
      case "open": return a.text || "";
      case "select_all": return (a.picked || []).map((r) => App.cards.card(q, r)).join(" | ");
      case "order": return (a.seq || []).map((r) => App.cards.card(q, r)).join(" → ");
      default: return q.options[a.choice] ?? "";
    }
  }

  const MARK = { true: ["mk-ok", "✓ right"], false: ["mk-bad", "✕ wrong"], null: ["mk-dim", "check by hand"] };
  const autoTag = (auto) => {
    const [cls, word] = MARK[auto === undefined ? null : auto];
    return `<span class="auto-tag ${cls}">${word}</span>`;
  };

  // A person's answer to one question, marked against the right answer.
  function answerHtml(q, a) {
    if (!a || (q.type === "open" ? !a.text : q.type === "order" ? !(a.seq || []).length
        : q.type === "select_all" ? !(a.picked || []).length : a.choice === undefined)) {
      return `<p class="muted small">No answer.</p>`;
    }
    const auto = App.cards.check(q, a);
    if (q.type === "select_all") return App.ui.selectReview(q, { ...a, correct: auto });
    if (q.type === "order") return App.ui.orderReview(q, { ...a, correct: auto });
    if (q.type === "open") {
      return `
        <div class="your-answer"><span class="label">Wrote ${autoTag(auto)}</span><p>${esc(a.text)}</p></div>
        ${auto !== null ? App.ui.keypoints(App.grader.grade(q, a.text || "")) : ""}
        ${q.answer ? `<p class="small"><span class="label">Model answer</span> ${esc(q.answer)}</p>` : ""}`;
    }
    return `
      <p>${esc(q.options[a.choice] ?? "?")} ${autoTag(auto)}</p>
      ${auto ? "" : `<p class="small"><span class="label">Right answer</span> ${esc(q.options[q.answer_index])}</p>`}`;
  }

  // ---- misc ----------------------------------------------------------------
  const fmtWhen = (iso) => iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—";
  function fmtDuration(ms) {
    if (!(ms >= 0)) return "—";
    const s = Math.round(ms / 1000);
    return s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  const typeCounts = (qs) => {
    const c = {};
    for (const q of qs) c[q.type] = (c[q.type] || 0) + 1;
    return Object.entries(c).map(([t, n]) => `${n} ${App.util.typeLabel(t).toLowerCase()}`).join(" · ");
  };

  // Shown instead of the page when no Supabase project is connected.
  function setupHtml() {
    return `
      <div class="card pad team-setup">
        <p class="eyebrow">Team tests</p>
        <h1>Connect a Supabase project</h1>
        <ol class="setup-steps">
          <li>Create a free project on <a class="link" href="https://supabase.com" target="_blank" rel="noopener">supabase.com</a>.</li>
          <li>Open <b>SQL Editor</b>, paste <code>supabase/schema.sql</code> from this repo and press <b>Run</b>.</li>
          <li>From <b>Project Settings → API</b>, copy the <b>Project URL</b> and the <b>anon / publishable key</b>
            into <code>js/team/config.js</code>, then commit and push. Everyone using the site is then connected.</li>
        </ol>
        <form class="setup-try" data-act="connect">
          <p class="muted small">Just trying it out? You can connect only this browser:</p>
          <input class="input" name="url" placeholder="https://xxxx.supabase.co" required>
          <input class="input" name="key" placeholder="anon / publishable key" required>
          <button class="btn btn-primary" type="submit">Connect this browser</button>
        </form>
      </div>`;
  }
  function bindSetup(root) {
    root.querySelector("[data-act=connect]")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      App.db.saveLocalConnection(f.get("url"), f.get("key"));
      location.reload();
    });
  }

  const errorHtml = (e) => `<div class="feedback fb-bad" role="alert"><strong>Something went wrong</strong><p>${esc(e.message || e)}</p></div>`;

  App.team = { DEFAULTS, settingsOf, slug, parseTestFile, answerText, answerHtml, autoTag, fmtWhen, fmtDuration, typeCounts, setupHtml, bindSetup, errorHtml };
})();
