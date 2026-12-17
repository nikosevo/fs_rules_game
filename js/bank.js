// Indexes the question bank (data/questions.js) into chapters, sections and topics.
(function () {
  const raw = window.FS_BANK;
  if (!raw) throw new Error("No question bank loaded - run: python3 tools/build_data.py");

  const questions = raw.questions;
  const byId = new Map(questions.map((q) => [q.id, q]));

  // Chapters and sections, in rulebook order as they appear in the data.
  const chapters = [];
  const chapterMap = new Map();
  const sectionMap = new Map();

  for (const q of questions) {
    let ch = chapterMap.get(q.chapter);
    if (!ch) {
      ch = { id: q.chapter, title: q.chapter_title, sections: [], qids: [] };
      chapterMap.set(q.chapter, ch);
      chapters.push(ch);
    }
    ch.qids.push(q.id);

    let sec = sectionMap.get(q.section);
    if (!sec) {
      sec = { id: q.section, title: q.section_title, chapter: q.chapter, chapterTitle: q.chapter_title, qids: [] };
      sectionMap.set(q.section, sec);
      ch.sections.push(sec);
    }
    sec.qids.push(q.id);
  }

  const inScope = (q, ref) =>
    q.section === ref || q.chapter === ref || q.section.startsWith(ref + ".");

  const topics = (window.FS_TOPICS || []).map((t) => ({
    ...t,
    qids: questions
      .filter((q) =>
        (t.sections || []).some((ref) => inScope(q, ref)) ||
        (t.match && t.match.test(`${q.question} ${q.answer} ${(q.options || []).join(" ")}`)))
      .map((q) => q.id),
  }));

  const levels = Object.keys(raw.criticality_levels || {});
  const countBy = (qids, key) => {
    const out = {};
    for (const id of qids) {
      const v = byId.get(id)[key];
      out[v] = (out[v] || 0) + 1;
    }
    return out;
  };

  App.bank = {
    title: raw.title,
    shortTitle: raw.short_title || raw.title,
    source: raw.source,
    note: raw.note,
    levels,
    levelInfo: raw.criticality_levels || {},
    questions,
    byId,
    get: (id) => byId.get(id),
    chapters,
    chapter: (id) => chapterMap.get(id),
    section: (id) => sectionMap.get(id),
    sections: [...sectionMap.values()],
    topics,
    topic: (id) => topics.find((t) => t.id === id),
    countBy,
    card: (q, ref) => App.cards.card(q, ref),
  };
})();
