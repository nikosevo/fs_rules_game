// A "set" is any pool of questions you can test on: a section, chapter,
// topic, criticality level, or a special set built from your progress.
// Every test route resolves through here, so adding a new kind of test
// means adding one case below.
(function () {
  const { bank, store, util } = App;

  // ---- Daily training ----------------------------------------------------
  // ~25 questions (~12 min), filled in priority order:
  //   1. at-risk questions          2. other misses, critical first
  //   3. reviews due today (oldest first, critical first)   4. new questions
  // A few slots are kept for new questions so you keep moving through the bank.
  const DAILY = { size: 25, newSlots: 5, minutesPerQuestion: 0.5 };
  const LEVEL_RANK = { critical: 0, important: 1, good_to_know: 2 };
  const byLevel = (a, b) => LEVEL_RANK[bank.get(a).criticality] - LEVEL_RANK[bank.get(b).criticality];

  function dailyPlan() {
    const taken = new Set();
    const take = (ids, max) => {
      const out = [];
      for (const id of ids) {
        if (out.length >= max) break;
        if (!taken.has(id)) { taken.add(id); out.push(id); }
      }
      return out;
    };
    const unseen = bank.questions.filter((q) => store.status(q.id) === "unseen").map((q) => q.id);
    const backlogRoom = DAILY.size - Math.min(DAILY.newSlots, unseen.length);

    const risk = take(util.shuffle(store.riskIds()), backlogRoom);
    const missed = take(util.shuffle(store.missedIds()).sort(byLevel), backlogRoom - risk.length);
    const due = take(
      store.dueIds().sort((a, b) => store.dueAt(a) - store.dueAt(b) || byLevel(a, b)),
      backlogRoom - risk.length - missed.length);
    const fresh = take(util.shuffle(unseen).sort(byLevel), DAILY.size - risk.length - missed.length - due.length);

    // Weak spots first (so they get done even if you stop early), the rest mixed.
    const qids = [...util.shuffle([...risk, ...missed]), ...util.shuffle([...due, ...fresh])];
    return { qids, risk, missed, due, fresh, minutes: Math.round(qids.length * DAILY.minutesPerQuestion) };
  }

  const SPECIAL = {
    daily: {
      title: "Daily training",
      desc: "At-risk questions, then misses, then reviews that are due, then a few new ones.",
      qids: () => dailyPlan().qids,
      keepOrder: true,
    },
    smart: {
      title: "Smart review",
      desc: "Misses first, then new questions, then whatever you know least.",
      qids: () => {
        const rank = (id) => {
          const st = store.status(id);
          const box = store.record(id)?.box || 0;
          if (st === "missed") return 0;
          if (st === "unseen") return 1;
          if (st === "learning") return 2 + box;
          return 10 + box;
        };
        // shuffle first so equal ranks come out in random order
        return util.shuffle(bank.questions.map((q) => q.id)).sort((a, b) => rank(a) - rank(b));
      },
      keepOrder: true,
    },
    mistakes: {
      title: "Try again",
      desc: "Every question you got wrong last time you saw it.",
      qids: () => store.missedIds(),
    },
    flagged: {
      title: "Flagged",
      desc: "Questions you marked to come back to.",
      qids: () => store.flaggedIds(),
    },
    cross: {
      title: "Cross-rule",
      desc: "Questions that tie several rules together.",
      qids: () => bank.questions.filter((q) => q.cross_rule).map((q) => q.id),
    },
    all: {
      title: "Everything",
      desc: "The whole electrical question bank.",
      qids: () => bank.questions.map((q) => q.id),
    },
  };

  function resolve(kind, id) {
    switch (kind) {
      case "section": {
        const s = bank.section(id);
        return s && { kind, id, eyebrow: s.id, title: s.title, desc: `${s.chapter} · ${s.chapterTitle}`, qids: s.qids };
      }
      case "chapter": {
        const c = bank.chapter(id);
        return c && { kind, id, eyebrow: c.id, title: c.title, desc: `${c.sections.length} sections, whole chapter`, qids: c.qids };
      }
      case "topic": {
        const t = bank.topic(id);
        return t && { kind, id, eyebrow: "Topic", title: t.name, desc: t.desc, qids: t.qids };
      }
      case "level": {
        if (!bank.levels.includes(id)) return null;
        return {
          kind, id, eyebrow: "Criticality", title: util.critLabel(id),
          desc: bank.levelInfo[id] || "",
          qids: bank.questions.filter((q) => q.criticality === id).map((q) => q.id),
        };
      }
      case "special": {
        const s = SPECIAL[id];
        return s && { kind, id, eyebrow: "Practice", title: s.title, desc: s.desc, qids: s.qids(), keepOrder: !!s.keepOrder };
      }
      case "ids": {
        // ad-hoc list, e.g. "retry the misses from this session"
        const qids = id.split(",").filter((x) => bank.byId.has(x));
        return { kind, id, eyebrow: "Practice", title: "Retry misses", desc: "The questions you just got wrong.", qids };
      }
    }
    return null;
  }

  App.sets = { resolve, SPECIAL, DAILY, dailyPlan };
})();
