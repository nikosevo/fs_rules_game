// Grades a typed recall answer against a question's key points.
//
// Each key point is a short phrase ("≥40 mm push-type e-stop"). Both it and the
// typed answer are normalised (synonyms, units, symbols), split into terms
// (numbers with units, acronyms, content words), and the point counts as hit
// when enough of its terms appear in the typed answer.
//
// It checks words and numbers, not meaning. The test marks an answer correct
// when no required key point is missing: ✓ (hit) and ~ (close enough) both count.
//
// Key points come from `question.keypoints` in the JSON. A point may list
// alternatives separated by " | " ("photographs | photos"). Without keypoints the
// model answer is split on ; , and →. Text in (parentheses) is shown but not required. A point starting with "?" is optional
// (e.g. the working of a calculation): it counts if you wrote it, but leaving
// it out costs nothing.
(function (root) {
  // ---- normalisation -----------------------------------------------------

  // Applied before lower-casing (case matters for MΩ vs mΩ).
  const CASED = [
    [/MΩ/g, " megaohm "], [/mΩ/g, " milliohm "], [/kΩ/g, " kohm "], [/[ΩΩ]/g, " ohm "],
    [/MJ/g, " megajoule "],
  ];

  // Multi-word phrases -> one canonical token, so "shutdown circuit" == "SDC".
  // Longest first; applied to both the key point and the typed answer.
  const PHRASES = [
    ["brake system plausibility device", "bspd"], ["insulation monitoring device", "imd"],
    ["accumulator management system", "ams"], ["battery management system", "ams"], ["bms", "ams"],
    ["tractive system active light", "tsal"], ["tractive system master switch", "tsms"],
    ["tractive system measuring point", "tsmp"], ["low voltage master switch", "lvms"],
    ["accumulator isolation relay", "air"], ["electrical system officer", "eso"],
    ["accelerator pedal position sensor", "apps"], ["brake over travel switch", "bots"], ["brake overtravel switch", "bots"],
    ["high voltage disconnect", "hvd"], ["system critical signal", "scs"], ["system status light", "ssl"],
    ["accumulator container", "tsac"], ["printed circuit board", "pcb"], ["current transformer", "ct"],
    ["shutdown circuit", "sdc"], ["shut down circuit", "sdc"], ["low voltage system", "lvs"],
    ["tractive system", "ts"], ["low voltage", "lv"], ["lvs", "lv"], ["high voltage", "hv"],
    ["ready to drive", "readytodrive"], ["r2d", "readytodrive"], ["lifepo4", "lifepo"],
    ["emergency stop", "estop"], ["e stop", "estop"], ["pre charge", "precharge"], ["dc link", "dclink"],
    ["lock out", "lockout"], ["tag out", "tagout"], ["non programmable", "nonprogrammable"],
    ["hard wired", "hardwired"], ["short circuited", "shorted"], ["short circuit", "short"],
    ["temperatures", "temp"], ["temperature", "temp"], ["temps", "temp"],
    ["at least", "atleast"], ["minimum", "atleast"], ["no less than", "atleast"], ["min", "atleast"],
    ["at most", "atmost"], ["or less", "atmost"], ["no more than", "atmost"], ["up to", "atmost"],
    ["more than", "above"], ["greater than", "above"], ["higher than", "above"], ["over", "above"],
    ["less than", "below"], ["lower than", "below"], ["under", "below"],
    ["cannot", "not"], ["can t", "not"], ["mustn t", "not"], ["must not", "not"], ["don t", "not"],
    ["doesn t", "not"], ["isn t", "not"], ["never", "not"], ["no", "not"], ["without", "not"],
    ["one", "1"], ["two", "2"], ["three", "3"], ["four", "4"], ["five", "5"], ["six", "6"], ["ten", "10"],
    ["twice", "2"], ["half", "0.5"],
    // same idea, different words
    ["power cycling", "powercycle"], ["power cycled", "powercycle"], ["power cycle", "powercycle"],
    ["turn off and on", "powercycle"], ["switch off and on", "powercycle"], ["off and on again", "powercycle"],
    ["cycling", "powercycle"], ["cycled", "powercycle"], ["cycle", "powercycle"],
    ["restarting", "powercycle"], ["restart", "powercycle"], ["rebooting", "powercycle"], ["reboot", "powercycle"],
["failure", "fail"], ["failed", "fail"], ["fails", "fail"], ["failing", "fail"],
    ["disconnecting", "disable"], ["disconnects", "disable"], ["disconnected", "disable"], ["disconnect", "disable"],
    ["disabling", "disable"], ["disables", "disable"], ["disabled", "disable"],
    ["deactivates", "disable"], ["deactivate", "disable"], ["cuts off", "disable"], ["cut off", "disable"],
    ["separately", "different"], ["separate", "different"], ["distinct", "different"],
    ["wires", "line"], ["wire", "line"], ["lines", "line"],
    ["leads to", "gives"], ["lead to", "gives"], ["results in", "gives"], ["produces", "gives"], ["produce", "gives"],
    ["causes", "gives"], ["cause", "gives"], ["give", "gives"],
    ["implausibility", "fault"], ["implausible", "fault"], ["condition", "fault"], ["error", "fault"],
  ].sort((a, b) => b[0].length - a[0].length);
  // single long words from PHRASES, matched with typo tolerance
  const FUZZY_KEYS_LIST = PHRASES.map(([from]) => from).filter((f) => /^[a-z]{8,}$/.test(f));
  const FUZZY_KEYS = new Set(FUZZY_KEYS_LIST);
  const PHRASE_RE = PHRASES.map(([from, to]) => [new RegExp(`\\b${from}\\b`, "g"), ` ${to} `]);

  // unit spelling -> [base unit, factor]
  const UNITS = {
    v: ["v", 1], kv: ["v", 1e3], mv: ["v", 1e-3], volt: ["v", 1], volts: ["v", 1],
    a: ["a", 1], ma: ["a", 1e-3], ka: ["a", 1e3], amp: ["a", 1], amps: ["a", 1],
    w: ["w", 1], kw: ["w", 1e3], watt: ["w", 1], watts: ["w", 1],
    ohm: ["ohm", 1], ohms: ["ohm", 1], kohm: ["ohm", 1e3], megaohm: ["ohm", 1e6], milliohm: ["ohm", 1e-3],
    "ohm/v": ["ohm/v", 1], "ohms/v": ["ohm/v", 1], "ohm/volt": ["ohm/v", 1],
    s: ["s", 1], sec: ["s", 1], secs: ["s", 1], second: ["s", 1], seconds: ["s", 1], ms: ["s", 1e-3],
    minute: ["s", 60], minutes: ["s", 60], h: ["s", 3600], hz: ["hz", 1],
    mm: ["m", 1e-3], cm: ["m", 1e-2], m: ["m", 1],
    mm2: ["m2", 1e-6], cm2: ["m2", 1e-4], m2: ["m2", 1],
    kg: ["kg", 1], g: ["kg", 1e-3], n: ["n", 1], j: ["j", 1], kj: ["j", 1e3], megajoule: ["j", 1e6],
    percent: ["pct", 1], degc: ["degc", 1], deg: ["deg", 1],
  };
  // a whole number, then (maybe) the word right after it; terms() decides if that word is a unit
  const NUM_RE = /(?<![\w.])(\d+(?:\.\d+)?)(?![\d.])\s*([a-z][a-z0-9\/]*)?/g;

  const STOP = new Set(("the a an and or of to in on at by for with from into is are be been being it its " +
    "that this these those which who whom as each every all any must may should shall can could will would " +
    "only also eg e g ie i etc than then so if when while per there their them they has have had do does " +
    "via both either other some such same what where how up out off own just very well x " +
    "after before until once whenever again between gives " +
    "atleast atmost above below").split(" "));

  function normalize(text) {
    let s = String(text || "");
    for (const [re, to] of CASED) s = s.replace(re, to);
    s = s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
    s = s
      // rule references: "EV 5.8.14" / "t4.3" -> one exact token
      .replace(/\b(ev|t|in|a|d)\s?(\d+(?:\.\d+)+)\b/g, (_, p, n) => ` ref${p}${n.replace(/\./g, "_")} `)
      .replace(/(\d),(\d)(?!\d{2})/g, "$1.$2")        // 0,5 -> 0.5 (not 1,000)
      .replace(/≥|>=|⩾/g, " atleast ").replace(/≤|<=|⩽/g, " atmost ")
      .replace(/>/g, " above ").replace(/</g, " below ")
      .replace(/°\s?c\b/g, " degc ").replace(/°/g, " deg ").replace(/%/g, " percent ")
      .replace(/[µμ]/g, "u").replace(/²/g, "2").replace(/[×*·]/g, " x ")
      .replace(/[’'`´]/g, " ").replace(/[“”"«»()[\]{}:;,!?=≈~+→←–—-]/g, " ")
      .replace(/\.(?!\d)/g, " ")                      // sentence dots, keep decimals
      .replace(/\/(?!v\b|volt\b)/g, " ")              // "AIRs/IMD" -> words, keep "ohm/v"
      .replace(/\s+/g, " ");
    // Typo-tolerant synonyms: "impaussibility" -> "implausibility" before the phrase map runs.
    s = s.replace(/[a-z]{8,}/g, (w) => FUZZY_KEYS.has(w) ? w
      : FUZZY_KEYS_LIST.find((k) => Math.abs(k.length - w.length) <= 2 && lev(k, w, k.length >= 9 ? 2 : 1) <= (k.length >= 9 ? 2 : 1)) || w);
    for (const [re, to] of PHRASE_RE) s = s.replace(re, to);
    return s.replace(/\s+/g, " ").trim();
  }

  // ---- terms -------------------------------------------------------------

  const stem = (w) => w.length <= 4 ? w
    : w.replace(/(ations?|ings?|edly|ers?|ed|es|ly|ment|ments|s)$/, "") || w;

  // A number (with the word after it, which may be its unit) or a word.
  const TOKEN_RE = new RegExp(NUM_RE.source + "|([a-z][a-z0-9_]*)", "g");

  // -> { seq: [{n} | {w}] in reading order, nums: [{v, unit, raw}], words: [stem] }
  function terms(text) {
    const norm = normalize(text);
    const seq = [];
    const pushWord = (w) => {
      if (!w || STOP.has(w) || (UNITS[w] && w.length < 3)) return;
      if (/^[a-z][a-z0-9_]*$/.test(w)) seq.push({ w: stem(w) });
    };
    for (const m of norm.matchAll(TOKEN_RE)) {
      if (m[1] === undefined) { pushWord(m[3]); continue; }
      const raw = parseFloat(m[1]);
      const word = m[2];
      if (word && UNITS[word]) { const [unit, f] = UNITS[word]; seq.push({ n: { raw, v: raw * f, unit } }); }
      else if (word === "k") seq.push({ n: { raw: raw * 1e3, v: raw * 1e3, unit: null } });
      else { seq.push({ n: { raw, v: raw, unit: null } }); pushWord(word); } // not a unit: keep the word
    }
    return { seq, nums: seq.filter((t) => t.n).map((t) => t.n), words: seq.filter((t) => t.w).map((t) => t.w) };
  }

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  function wordMatch(key, typedWords) {
    const tol = key.length >= 9 ? 2 : key.length >= 5 ? 1 : 0;
    return typedWords.some((t) =>
      t === key ||
      (tol && lev(key, t, tol) <= tol) ||
      // same root: "insul" / "insulat", "ground" / "grounding"
      (Math.min(key.length, t.length) >= 5 && (key.startsWith(t) || t.startsWith(key))));
  }

  // 1 %: lets 8.33 match 8.3, but not 295 vs 300
const close = (a, b) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 0.01);

  function numMatch(key, typedNums) {
    return typedNums.some((t) => {
      if (key.unit && t.unit) return key.unit === t.unit && close(t.v, key.v);
      // one side has no unit ("15k" or "20 A" vs "20"): compare as written or in base units
      return close(t.raw, key.raw) || close(t.v, key.v) || close(t.raw * 1e3, key.v);
    });
  }

  // ---- grading -----------------------------------------------------------

  const NUM_WEIGHT = 2;
  // Words that also appear in another key point of the same question tell the points
  // apart less, so they count less ("mounting points" in "harness / firewall mounting points").
  const SHARED_WEIGHT = 0.4;

  // Share of a key point's terms that must appear (numbers and "not" are always required).
  const HIT = 0.6, PARTIAL = 0.34;

  const wordWeight = (w, shared) => (shared.has(w) ? SHARED_WEIGHT : 1);

  function scoreWindow(k, total, win, shared) {
    const nums = win.filter((t) => t.n).map((t) => t.n);
    const words = win.filter((t) => t.w).map((t) => t.w);
    let got = 0, numsOk = true;
    for (const n of k.nums) { if (numMatch(n, nums)) got += NUM_WEIGHT; else numsOk = false; }
    for (const w of k.words) if (wordMatch(w, words)) got += wordWeight(w, shared);
    const ratio = got / total;
    // "not obstructed" vs "obstructed": a dropped negation can never be a full hit
    const negOk = !k.words.includes("not") || words.includes("not");
    // A wrong/missing number is a miss. A missing "not" can't be a full hit, but it can be
    // ~ (close enough): "ESO must be present" is the same rule as "locked OFF when no ESO present".
    const status = !numsOk ? "miss" : ratio >= HIT && negOk ? "hit" : ratio >= PARTIAL ? "partial" : "miss";
    return { ratio, status };
  }

  // "(…)" in a key point is context for the reader, not something you must write
  const coreTerms = (alt) => { const core = alt.replace(/\([^)]*\)/g, " ").trim(); return terms(core || alt); };

  function scoreAlt(alt, typed, shared) {
    const k = coreTerms(alt);
    const total = k.nums.length * NUM_WEIGHT + k.words.reduce((t, w) => t + wordWeight(w, shared), 0);
    if (!total) return null;
    // A point only counts words written close together, so words from one point
    // can't fill in another ("firewall mounting points" doesn't cover "harness mounting points").
    const size = Math.max(6, 2 * k.seq.length + 2);
    const seq = typed.seq;
    let best = { ratio: 0, status: "miss" };
    for (let i = 0; i === 0 || i + size <= seq.length; i++) {
      const r = scoreWindow(k, total, seq.slice(i, i + size), shared);
      if (RANK[r.status] > RANK[best.status] || (r.status === best.status && r.ratio > best.ratio)) best = r;
    }
    return best;
  }

  function keypointsOf(q) {
    if (Array.isArray(q.keypoints) && q.keypoints.length) return q.keypoints;
    return String(q.answer).split(/[;→]|,(?![^(]*\))/).map((p) => p.trim()).filter(Boolean);
  }

  const RANK = { hit: 2, partial: 1, miss: 0 };

  const altsOf = (kp) => String(kp).replace(/^\?\s*/, "").split(/\s+\|\s+/);

  // words that appear in two or more key points of this question
  function sharedWords(kps) {
    const seen = new Map();
    kps.forEach((kp, i) => {
      for (const alt of altsOf(kp)) for (const w of coreTerms(alt).words) {
        if (!seen.has(w)) seen.set(w, new Set());
        seen.get(w).add(i);
      }
    });
    return new Set([...seen].filter(([, pts]) => pts.size > 1).map(([w]) => w));
  }

  function grade(q, typedText) {
    const typed = terms(typedText);
    const kps = keypointsOf(q);
    const shared = sharedWords(kps);
    const points = kps.map((kp) => {
      const optional = String(kp).startsWith("?");
      const alts = String(kp).replace(/^\?\s*/, "").split(/\s+\|\s+/);
      let best = null;
      for (const alt of alts) {
        const r = scoreAlt(alt, typed, shared);
        if (r && (!best || RANK[r.status] > RANK[best.status] || r.ratio > best.ratio && r.status === best.status)) best = r;
      }
      return { label: alts[0], optional, status: best ? best.status : "miss", ratio: best ? best.ratio : 0 };
    });

    // optional points only count when they help
    const counted = points.filter((p) => !p.optional || p.status === "hit");
    const hits = counted.filter((p) => p.status === "hit").length;
    const partials = counted.filter((p) => p.status === "partial").length;
    const score = counted.length ? (hits + 0.5 * partials) / counted.length : 0;
    const verdict = !typed.words.length && !typed.nums.length ? "empty"
      : score >= 0.75 ? "right" : score >= 0.25 ? "partial" : "wrong";
    // Pass/fail used by the test: every required (non-optional) point must be ✓ or ~ (close enough).
    const required = points.filter((p) => !p.optional);
    const requiredHit = required.filter((p) => p.status !== "miss").length;
    const passed = required.length > 0 && requiredHit === required.length;
    return { points, hits, partials, score, verdict, passed, requiredHit, required: required.length };
  }

  const api = { grade, normalize, terms, keypointsOf };
  if (root.App) root.App.grader = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
