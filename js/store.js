// Progress storage. Lives in localStorage (per browser, per file location);
// Export/Import on the Stats page turns it into a portable .json file.
//
// Shape (version 1, fields added over time are optional so old saves still load):
// {
//   version: 1,
//   q: { [questionId]: {
//        seen, right, wrong,      // totals
//        streak,                  // correct answers in a row
//        wrongStreak,             // wrong answers in a row
//        box,                     // Leitner box 0-5: +1 when right, 0 when wrong
//        due,                     // when it's next due for review (ms, start of a day)
//        risk,                    // true while a critical question is "at risk"
//        last, at, flag } },      // last result, last answered (ms), flagged
//   log: [ [questionId, 1|0, minutesSinceEpoch], ... ],   // every answer, oldest first
//   sessions: [ { id, kind, setId, title, total, correct, missed:[ids], byLevel, answers, startedAt, finishedAt, daily? } ],
//   daily: { streak, lastDay, days: { "YYYY-MM-DD": { sessions, answered, correct } } },
//   active: <session in progress or null>,
//   settings: { length, level, order, feedback },
//   theme: "light" | "dark" | null
// }
(function () {
  const KEY = "fsrules.progress.v1";
  const MAX_SESSIONS = 300;
  const MAX_LOG = 20000;
  const DAY = 86400000;

  // Review gaps in days, indexed by Leitner box after a correct answer.
  const INTERVALS = [0, 1, 2, 4, 8, 16];

  // "At risk": a question of one of these levels that you keep getting wrong.
  // It stays at risk until you get it right twice in a row.
  const RISK = { levels: ["critical"], wrongInARow: 3, minSeen: 4, maxAccuracy: 0.5 };

  const fresh = () => ({
    version: 1,
    q: {},
    log: [],
    sessions: [],
    daily: { streak: 0, lastDay: null, days: {} },
    active: null,
    settings: { length: "20", level: "all", order: "shuffle", feedback: "instant" },
    theme: null,
  });

  let state = load();

  function load() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY));
      if (parsed && parsed.version === 1) return merge(parsed);
    } catch (e) {
      console.warn("Could not read saved progress, starting fresh.", e);
    }
    return fresh();
  }

  function merge(parsed) {
    const base = fresh();
    return {
      ...base, ...parsed,
      settings: { ...base.settings, ...parsed.settings },
      daily: { ...base.daily, ...parsed.daily },
      log: parsed.log || [],
    };
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.error("Could not save progress", e);
    }
  }

  // ---- dates ----
  const dayStart = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayKey = (t = Date.now()) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const rec = (id) =>
    (state.q[id] ||= { seen: 0, right: 0, wrong: 0, streak: 0, wrongStreak: 0, box: 0, due: 0, risk: false, last: null, at: 0, flag: false });

  // unseen | missed | learning | mastered
  function status(id) {
    const r = state.q[id];
    if (!r || !r.seen) return "unseen";
    if (r.last === false) return "missed";
    if (r.streak >= 2) return "mastered";
    return "learning";
  }

  // Saves from before `due` existed: derive it from the last answer and the box.
  const dueAt = (r) => r.due ?? dayStart(r.at) + INTERVALS[r.box || 0] * DAY;

  function riskTriggered(id, r) {
    if (!RISK.levels.includes(App.bank.get(id)?.criticality)) return false;
    return (r.wrongStreak || 0) >= RISK.wrongInARow ||
      (r.seen >= RISK.minSeen && r.right / r.seen < RISK.maxAccuracy);
  }

  App.store = {
    get state() { return state; },
    RISK,
    save,
    status,
    dayKey,
    record(id) { return state.q[id]; },

    answer(id, correct) {
      const r = rec(id);
      const now = Date.now();
      r.seen++;
      if (correct) {
        r.right++; r.streak++; r.wrongStreak = 0; r.box = Math.min(5, r.box + 1);
        r.due = dayStart(now) + INTERVALS[r.box] * DAY;
      } else {
        r.wrong++; r.streak = 0; r.wrongStreak = (r.wrongStreak || 0) + 1; r.box = 0;
        r.due = dayStart(now);
      }
      r.last = correct;
      r.at = now;
      if (riskTriggered(id, r)) r.risk = true;
      if (r.risk && r.streak >= 2) r.risk = false;

      state.log.push([id, correct ? 1 : 0, Math.round(now / 60000)]);
      if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
      save();
    },

    toggleFlag(id) {
      const r = rec(id);
      r.flag = !r.flag;
      save();
      return r.flag;
    },
    isFlagged: (id) => !!state.q[id]?.flag,
    isRisk: (id) => !!state.q[id]?.risk,
    wrongStreak: (id) => state.q[id]?.wrongStreak || 0,

    missedIds: () => App.bank.questions.filter((q) => status(q.id) === "missed").map((q) => q.id),
    flaggedIds: () => App.bank.questions.filter((q) => state.q[q.id]?.flag).map((q) => q.id),
    riskIds: () => App.bank.questions.filter((q) => state.q[q.id]?.risk).map((q) => q.id),

    // Answered before, not currently missed, and due for review today or earlier.
    dueIds() {
      const end = dayStart() + DAY;
      return App.bank.questions
        .filter((q) => { const r = state.q[q.id]; return r?.seen && r.last !== false && dueAt(r) < end; })
        .map((q) => q.id);
    },
    dueAt: (id) => state.q[id] ? dueAt(state.q[id]) : 0,

    // Counts per status for a set of question ids.
    summary(qids) {
      const s = { n: qids.length, unseen: 0, learning: 0, mastered: 0, missed: 0, right: 0, attempts: 0, risk: 0 };
      for (const id of qids) {
        s[status(id)]++;
        const r = state.q[id];
        if (r) { s.right += r.right; s.attempts += r.seen; if (r.risk) s.risk++; }
      }
      s.accuracy = s.attempts ? s.right / s.attempts : null;
      return s;
    },

    // ---- daily training ----
    dailyStreak() {
      const { lastDay, streak } = state.daily;
      return lastDay === dayKey() || lastDay === dayKey(Date.now() - DAY) ? streak : 0;
    },
    dailyDoneToday: () => state.daily.lastDay === dayKey(),
    completeDaily(summary) {
      const d = state.daily;
      const today = dayKey();
      if (d.lastDay !== today) {
        d.streak = d.lastDay === dayKey(Date.now() - DAY) ? d.streak + 1 : 1;
        d.lastDay = today;
      }
      const day = (d.days[today] ||= { sessions: 0, answered: 0, correct: 0 });
      day.sessions++;
      day.answered += summary.total;
      day.correct += summary.correct;
      save();
    },

    setActive(session) { state.active = session; save(); },
    addSession(summary) {
      state.sessions.unshift(summary);
      state.sessions.length = Math.min(state.sessions.length, MAX_SESSIONS);
      save();
    },
    sessionById: (id) => state.sessions.find((s) => s.id === id),

    setSettings(patch) { Object.assign(state.settings, patch); save(); },
    setTheme(theme) { state.theme = theme; save(); },

    exportFile() {
      const blob = new Blob([JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `fs-rules-progress-${dayKey()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    },

    importText(text) {
      const parsed = JSON.parse(text);
      if (!parsed || parsed.version !== 1 || typeof parsed.q !== "object") {
        throw new Error("This doesn't look like an FS Rules progress file.");
      }
      delete parsed.exportedAt;
      state = merge(parsed);
      save();
    },

    reset() { state = fresh(); save(); },
  };
})();
