// Router + navbar. Routes are hash based so everything works from file://.
//
//   #/                      home
//   #/setup/<kind>/<id>     test setup (kind: section|chapter|topic|level|special|ids)
//   #/daily                 start (or resume) today's daily training
//   #/play                  the running test
//   #/results/<sessionId>   results of a finished test
//   #/review                try again (misses + flagged)
//   #/stats                 stats
(function () {
  const { bank, store, util } = App;
  const { esc, link } = util;
  const view = document.getElementById("view");
  let cleanup = null;

  const ROUTES = {
    "": "home",
    setup: "setup",
    play: "play",
    daily: "daily",
    results: "results",
    review: "review",
    stats: "stats",
  };

  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    const name = ROUTES[parts[0]] || "home";

    if (cleanup) { cleanup(); cleanup = null; }
    closeMenu();
    cleanup = App.views[name].render(view, parts.slice(1)) || null;

    // nav state
    const navKey = { home: "home", setup: "tests", play: "tests", daily: "tests", results: "tests", review: "review", stats: "stats" }[name];
    document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === navKey));
    updateBadge();
    window.scrollTo(0, 0);
  }

  function updateBadge() {
    const n = store.missedIds().length;
    const badge = document.getElementById("miss-badge");
    badge.textContent = n;
    badge.hidden = !n;
  }

  // ---- Tests menu -------------------------------------------------------
  const menuBtn = document.getElementById("tests-btn");
  const menu = document.getElementById("tests-menu");

  function buildMenu() {
    const item = (href, title, meta) =>
      `<a class="menu-item" href="${href}" role="menuitem"><span>${esc(title)}</span><span class="muted small">${meta}</span></a>`;
    const levelCount = (l) => bank.questions.filter((q) => q.criticality === l).length;

    menu.innerHTML = `
      <div class="menu-col">
        <h4>By topic</h4>
        <div class="menu-topics">
          ${bank.topics.filter((t) => t.qids.length).map((t) => item(link("setup", "topic", t.id), t.name, t.qids.length)).join("")}
        </div>
      </div>
      <div class="menu-col">
        <h4>By criticality</h4>
        ${bank.levels.map((l) => item(link("setup", "level", l), util.critLabel(l), levelCount(l))).join("")}
        <h4>Practice</h4>
        ${item("#/daily", "Daily training", "~12 min")}
        ${item(link("setup", "special", "smart"), "Smart review", "adaptive")}
        ${item(link("setup", "special", "mistakes"), "Try again", "your misses")}
        ${item(link("setup", "special", "flagged"), "Flagged", "press F in a test")}
        ${item(link("setup", "special", "cross"), "Cross-rule", bank.questions.filter((q) => q.cross_rule).length)}
        ${item(link("setup", "special", "all"), "Everything", bank.questions.length)}
      </div>`;
  }

  function openMenu() { menu.hidden = false; menuBtn.setAttribute("aria-expanded", "true"); }
  function closeMenu() { menu.hidden = true; menuBtn.setAttribute("aria-expanded", "false"); }

  menuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    menu.hidden ? openMenu() : closeMenu();
  });
  document.addEventListener("click", (e) => { if (!menu.contains(e.target) || e.target.closest("a")) closeMenu(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });

  // ---- Theme ------------------------------------------------------------
  const themeBtn = document.getElementById("theme-btn");
  function applyTheme() {
    const t = store.state.theme;
    if (t) document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
  }
  themeBtn.addEventListener("click", () => {
    const dark = store.state.theme
      ? store.state.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
    store.setTheme(dark ? "light" : "dark");
    applyTheme();
  });

  App.refresh = route;

  applyTheme();
  buildMenu();
  window.addEventListener("hashchange", route);
  route();
})();
