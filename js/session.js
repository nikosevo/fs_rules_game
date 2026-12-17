// A session is one run through a test. It's stored as `store.state.active`
// so you can close the tab mid-test and resume from the home page.
(function () {
  const { bank, store, util } = App;

  function start(set, opts) {
    let qids = set.qids.slice();
    if (opts.level === "critical") qids = qids.filter((id) => bank.get(id).criticality === "critical");
    if (!set.keepOrder && opts.order === "shuffle") qids = util.shuffle(qids);
    if (opts.length !== "all") qids = qids.slice(0, Number(opts.length));

    const session = {
      id: "s" + Date.now().toString(36),
      kind: set.kind,
      setId: set.id,
      title: set.title,
      eyebrow: set.eyebrow,
      feedback: opts.feedback,
      qids,
      i: 0,
      answers: {}, // qid -> { correct, choice?, text? }
      riskBefore: store.riskIds(),
      day: store.dayKey(),
      startedAt: Date.now(),
    };
    store.setActive(session);
    return session;
  }

  const active = () => store.state.active;

  const isDaily = (s) => s && s.kind === "special" && s.setId === "daily";

  // One click from Home: resume today's daily session, or build a fresh one.
  function startDaily() {
    const s = active();
    if (isDaily(s) && s.day === store.dayKey()) return s;
    return start(App.sets.resolve("special", "daily"), { length: "all", level: "all", order: "keep", feedback: "instant" });
  }

  // Record an answer for the current question. Progress is saved immediately,
  // so quitting halfway still counts what you answered.
  function answer(payload) {
    const s = active();
    const qid = s.qids[s.i];
    if (s.answers[qid]) return s.answers[qid];
    s.answers[qid] = payload;
    store.answer(qid, payload.correct);
    store.setActive(s);
    return payload;
  }

  // Cards for a select_all / order question: drawn once per question per session,
  // so a reload shows the same cards.
  function draw(q) {
    const s = active();
    s.draws ||= {};
    if (!s.draws[q.id]) { s.draws[q.id] = App.cards.draw(q); store.setActive(s); }
    return s.draws[q.id];
  }
  const { gradeSelect, gradeOrder } = App.cards;

  function next() {
    const s = active();
    s.i++;
    store.setActive(s);
    return s.i < s.qids.length;
  }

  function finish() {
    const s = active();
    const answered = s.qids.filter((id) => s.answers[id]);
    const missed = answered.filter((id) => !s.answers[id].correct);
    const byLevel = {};
    for (const id of answered) {
      const lv = bank.get(id).criticality;
      byLevel[lv] ||= { total: 0, correct: 0 };
      byLevel[lv].total++;
      if (s.answers[id].correct) byLevel[lv].correct++;
    }
    // at-risk changes caused by this session
    const before = new Set(s.riskBefore || []);
    const now = new Set(store.riskIds());
    const risk = {
      cleared: [...before].filter((id) => !now.has(id)),
      still: [...before].filter((id) => now.has(id)),
      added: [...now].filter((id) => !before.has(id)),
    };

    const summary = {
      id: s.id,
      daily: isDaily(s),
      risk,
      kind: s.kind,
      setId: s.setId,
      title: s.title,
      eyebrow: s.eyebrow,
      total: answered.length,
      planned: s.qids.length,
      correct: answered.length - missed.length,
      missed,
      answers: s.answers,
      byLevel,
      startedAt: s.startedAt,
      finishedAt: Date.now(),
    };
    store.addSession(summary);
    if (summary.daily && summary.total) store.completeDaily(summary);
    store.setActive(null);
    return summary;
  }

  function abandon() {
    store.setActive(null);
  }

  App.session = { start, startDaily, isDaily, active, draw, gradeSelect, gradeOrder, answer, next, finish, abandon };
})();
