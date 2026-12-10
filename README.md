# FS Rules Drill

A quiz app for memorising rulebooks, built for the Formula Student electrical rules.
Plain HTML, CSS and JavaScript: no server, no install, no build step to play.

**Run it:** clone the repo and double-click `index.html`.

It ships with a 10-question **example bank** so it works straight away. To study
for real, add your own question bank (see [Your own question bank](#your-own-question-bank)).

## What it does

- **Rule-section grid:** one card per rule section (e.g. EV 6.3 IMD) with a mastery bar.
- **Tests** by section, chapter, topic (BSPD, IMD, SDC…) or criticality, with
  10 / 20 / all questions, shuffled or in rule order, and instant or exam-style feedback.
- **Three question types:** multiple choice, true/false, and recall questions you
  answer by typing. Typed answers are graded automatically against key points.
- **Daily training:** about 25 questions (~12 min) built from your at-risk questions,
  then misses, then reviews that are due (spaced repetition), then a few new ones.
- **At risk:** critical questions you miss 3 times in a row are flagged until you
  get them right twice in a row.
- **Try again, flags, stats** (weakest sections, most-missed questions, streak).
- **Progress** saves in your browser automatically. Stats → Export / Import moves it
  between browsers as a `.json` file.

## Your own question bank

1. Copy `data/bank.example.json` to `data/bank.json` and replace the questions
   with your own (same format: see `schema` inside the file).
2. Run `python3 tools/build_data.py`. This writes `data/questions.js`.
3. Reload the page. It uses your bank whenever `data/questions.js` exists.

`data/bank.json`, `data/questions.js` and exported progress files are in
`.gitignore`, so your bank and your results never get committed.

Question `id`s are how progress is tracked: keep them stable when editing.

### Question format

```json
{
  "id": "EX1.2-02",
  "rules": ["EX 1.2.1"],
  "section": "EX 1.2", "section_title": "Power",
  "chapter": "EX 1", "chapter_title": "Circuit basics",
  "cross_rule": false,
  "type": "open",
  "criticality": "critical",
  "question": "A 600 V pack delivers 50 kW. What current flows?",
  "answer": "50 kW / 600 V ≈ 83.3 A.",
  "explanation": "",
  "keypoints": ["83.3 A", "? 50 kW / 600 V"]
}
```

- `type`: `multiple_choice` and `true_false` need `options` and `answer_index`; `open` needs `keypoints`
- `criticality`: `critical`, `important` or `good_to_know`

### Key points (typed answers)

A typed answer is correct only if **every** required key point is a full hit.

- one short phrase per thing you must mention; numbers with units matter most
- `? ` at the start = optional (e.g. the working of a calculation)
- ` | ` separates accepted alternatives: `"photographs | photos"`
- `(text in parentheses)` is shown as context but not required
- synonyms (SDC = shutdown circuit, ≥ = at least, kΩ = kohm…) live in `js/grader.js` (`PHRASES`, `UNITS`)
- a point only counts words written close together, and words shared by several
  points of a question count less, so one point can't fill in another
- filler words (the, after, until…) are ignored

After changing key points, run `node tools/test_grader.js`. Every model answer
must pass against its own key points, and leaving out any one point must fail.
If a correct answer in your own words fails, add an alternative with ` | `
or move the detail into parentheses.

## Project layout

```
index.html              shell: navbar + <main id="view">
css/styles.css          all styling; colors are CSS variables (light + dark)
data/
  bank.example.json     example bank (committed)
  questions.example.js  GENERATED from the example bank
  bank.json             your bank (gitignored, optional)
  questions.js          GENERATED from your bank (gitignored)
  topics.js             topic tests in the Tests menu
js/
  util.js     helpers, App namespace
  bank.js     indexes questions into chapters / sections / topics
  store.js    saved progress (localStorage), answer log, at-risk, review dates, export/import
  sets.js     turns a route (section, topic, level, daily…) into a question list
  session.js  a running test
  grader.js   grades typed answers against key points
  ui.js       shared pieces: mastery bar, chips, score ring, key-point checklist
  views/      one file per page: home, setup, play, daily, results, review, stats
  app.js      hash router + navbar
tools/build_data.py     banks -> data/*.js
tools/test_grader.js    grader tests
```

## Extending

- **A topic test:** add an entry to `data/topics.js` (topics with no questions are hidden).
- **A new kind of test:** add a case to `resolve()` in `js/sets.js`.
- **A new page:** add `js/views/<name>.js`, a `<script>` tag in `index.html`,
  and a route in `ROUTES` in `js/app.js`.

Scripts are classic `<script>` tags (not ES modules) because browsers block
modules and `fetch()` on `file://` pages.

See `PROGRESS.md` for what's done and what's next.
