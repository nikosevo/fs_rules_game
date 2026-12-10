// #/daily: one click into today's daily training (resumes it if already started).
(function () {
  const { session, ui } = App;

  App.views.daily = {
    render(root) {
      const s = session.startDaily();
      if (!s.qids.length) {
        session.abandon();
        root.innerHTML = ui.empty("Nothing to train today",
          "No misses, nothing due for review and no new questions left. Come back tomorrow.",
          `<a class="btn" href="#/">Home</a>`);
        return;
      }
      location.replace("#/play");
    },
  };
})();
