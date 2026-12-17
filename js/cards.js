// Shared question logic, used by the drill app and the team-test pages:
// card lookup / random draw for select_all and order questions, auto-checking and validation.
(function () {
  // select_all / order cards are refs: "t0" true, "f1" false, "s2" step, "d0" decoy
  const POOL = { t: "true_statements", f: "false_statements", s: "steps", d: "decoys" };
  const SHOW = { select_all: 6, order: 10 };
  const TYPES = ["multiple_choice", "true_false", "open", "select_all", "order"];

  const card = (q, ref) => (q[POOL[ref[0]]] || [])[Number(ref.slice(1))] ?? "(card removed from the question)";

  // select_all: 6 cards, a random number (≥1) of them true.
  // order: every real step plus decoys, up to 10 cards.
  function draw(q) {
    const { shuffle } = App.util;
    const refs = (k, list) => (list || []).map((_, i) => k + i);
    let cards;
    if (q.type === "select_all") {
      const T = shuffle(refs("t", q.true_statements));
      const F = shuffle(refs("f", q.false_statements));
      const n = Math.min(SHOW.select_all, T.length + F.length);
      const lo = Math.max(1, n - F.length);
      const hi = Math.max(lo, Math.min(T.length, n - 1));
      const k = lo + Math.floor(Math.random() * (hi - lo + 1));
      cards = [...T.slice(0, k), ...F.slice(0, n - k)];
    } else {
      const steps = refs("s", q.steps);
      const decoys = shuffle(refs("d", q.decoys));
      cards = [...steps, ...decoys.slice(0, Math.max(2, SHOW.order - steps.length))];
    }
    return shuffle(cards);
  }

  // Exactly the true cards ticked / exactly the real steps in order.
  const gradeSelect = (shown, picked) => {
    const truth = shown.filter((r) => r[0] === "t");
    return picked.length === truth.length && truth.every((r) => picked.includes(r));
  };
  const gradeOrder = (q, seq) => seq.length === q.steps.length && seq.every((r, i) => r === "s" + i);

  // true / false, or null when it can't be checked automatically (a typed answer without key points).
  function check(q, a) {
    if (!a) return false;
    switch (q.type) {
      case "select_all": return gradeSelect(a.shown || [], a.picked || []);
      case "order": return gradeOrder(q, a.seq || []);
      case "open":
        if (!q.keypoints || !q.keypoints.length || !App.grader) return null;
        return App.grader.grade(q, a.text || "").passed;
      default: return a.choice === q.answer_index;
    }
  }

  // Problems with one question, as text ("" = fine). Same rules as tools/build_data.py.
  function problems(q) {
    if (!q || typeof q !== "object") return "not an object";
    if (!q.id) return "no id";
    if (!TYPES.includes(q.type)) return `unknown type "${q.type}" (use ${TYPES.join(", ")})`;
    if (!q.question) return "no question text";
    const t = q.type;
    if ((t === "multiple_choice" || t === "true_false") &&
        !(Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer_index) && q.options[q.answer_index] !== undefined))
      return "needs options and a valid answer_index";
    if (t === "select_all" && !(q.true_statements?.length && q.false_statements?.length))
      return "needs true_statements and false_statements";
    if (t === "order" && !(q.steps?.length >= 2)) return "needs at least 2 steps";
    return "";
  }

  App.cards = { TYPES, SHOW, card, draw, gradeSelect, gradeOrder, check, problems };
})();
