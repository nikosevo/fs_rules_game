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
- **Five question types:**
  - multiple choice and true/false
  - **select all:** tick every true statement. Each attempt draws 6 cards with a
    random number (at least 1) of true ones, so you can't learn positions or counts.
  - **put in order:** drag the real steps into the right order. Fake steps are mixed in.
  - **recall:** type the answer, graded automatically against key points. Best for
    numbers and short facts.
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

- `type`:
  - `multiple_choice` and `true_false` need `options` and `answer_index`
  - `open` needs `keypoints`
  - `select_all` needs `true_statements` and `false_statements`. It is correct only
    if exactly the true cards shown are ticked. Write false statements as near-misses:
    a wrong number, a wrong item, the wrong side.
  - `order` needs `steps` (in the right order) and optionally `decoys` (fake steps).
    Up to 10 cards are shown. It is correct only if exactly the real steps are in, in order.
- `answer` is shown after answering for every type
- `criticality`: `critical`, `important` or `good_to_know`

#Paragraph-style questions ("list every…", "what are the rules for…") work better as
`select_all`; sequences work better as `order`. Typing whole paragraphs mostly tests wording.

## Key points (typed answers)

A typed answer is correct if **no** required key point is missing. Each point shows
✓ (hit), ~ (close enough, counts as correct) or ✕ (missing). A point with a wrong
number is always ✕.

- one short phrase per thing you must mention; numbers with units matter most
- `? ` at the start = optional (e.g. the working of a calculation)
- ` | ` separates accepted alternatives: `"photographs | photos"`
- `(text in parentheses)` is shown as context but not required
- synonyms (SDC = shutdown circuit, ≥ = at least, kΩ = kohm…) live in `js/grader.js` (`PHRASES`, `UNITS`)
- a point only counts words written close together, and words shared by several
  points of a question count less, so one point can't fill in another
- filler words (the, after, until…) are ignored

After changing key points, run `node tools/test_grader.js`. Every model answer
must pass against its own key points. It also reports how many answers that leave
out a whole point still pass (`--leaks` lists them).
If a correct answer in your own words fails, add an alternative with ` | `
or move the detail into parentheses.

## Team tests (online, with Supabase)

A team leader uploads a test, the team takes it online from a link, and the leader
reads everyone's answers. Two extra pages:

- **`team.html`:** pick an open test, write your name, answer, submit. Answers are kept
  in the browser until submitted (a reload doesn't lose them). With a time limit, the test
  submits itself when time runs out. If submitting fails, you can retry or download the answers.
- **`leader.html`:** upload a test JSON, open/close tests, copy the team link, read the
  answers by person or by question, export CSV / JSON, delete answers.

There's no login: anyone with the page can take tests, upload tests and read answers.
That's fine for a team that trusts each other; don't put secrets in a test.

### Setup (once per team, about 10 minutes)

1. Create a free project on [supabase.com](https://supabase.com).
2. In the dashboard, open **SQL Editor**, paste [`supabase/schema.sql`](supabase/schema.sql)
   and press **Run**. It creates the `tests` and `submissions` tables and their access
   rules. It's safe to run again.
3. Under **Project Settings → API**, copy the **Project URL** and the **anon / publishable
   key** into [`js/team/config.js`](js/team/config.js). The anon key is meant to be public;
   **never** put the `service_role` / secret key there.
4. Host the folder: on GitHub, **Settings → Pages → Deploy from a branch → main / (root)**.
   The team page is then `https://<user>.github.io/<repo>/team.html`, and the leader's
   is `…/leader.html`.

One Supabase project can be shared by several teams (all tests show in one list), or
each team leader can make their own and point their copy of `config.js` at it.
To try it without committing keys, the pages offer to connect only your own browser.

Free Supabase projects **pause after about a week without use**. Restore the project in the
dashboard before a test. The page says "Can't reach Supabase" when it's paused.

### Test file

The same question format as the bank (all five types), plus `settings`:

```json
{
  "title": "EV safety check · week 3",
  "settings": {
    "time_limit_min": 20,
    "shuffle_questions": true,
    "show_score": false,
    "show_answers": false,
    "instructions": "No notes. Typed answers are read by the team leader."
  },
  "questions": [
    { "id": "q1", "type": "multiple_choice", "question": "…", "options": ["…", "…"], "answer_index": 0 },
    { "id": "q2", "type": "open", "question": "In your own words: …" }
  ]
}
```

- `time_limit_min`: `0` = no limit
- `shuffle_questions`: each person gets a different order
- `show_score` / `show_answers`: shown to the person right after submitting
- `id`s are optional (`q1`, `q2`… are added); any other fields (`rules`, `section`…) are kept

The leader can change all settings on the upload page before saving.
A drill bank (`data/bank.json`) uploads as-is, too.
Multiple choice, true/false, select all and order are auto-checked. Typed answers are
auto-checked only if they have `keypoints`; otherwise they're marked "check by hand".
The auto-check is a hint for the leader, nothing more.
Example: [`data/test.example.json`](data/test.example.json).

## Project layout

```
index.html              shell: navbar + <main id="view">
css/styles.css          all styling; colors are CSS variables (light + dark)
data/
  bank.example.json     example bank (committed)
  questions.example.js  GENERATED from the example bank
  bank.json             your bank (gitignored, optional)
  test.example.json     example team test
  questions.js          GENERATED from your bank (gitignored)
  topics.js             topic tests in the Tests menu
js/
  util.js     helpers, App namespace
  bank.js     indexes questions into chapters / sections / topics
  store.js    saved progress (localStorage), answer log, at-risk, review dates, export/import
  sets.js     turns a route (section, topic, level, daily…) into a question list
  session.js  a running test; draws the cards for select-all / order questions
  grader.js   grades typed answers against key points
  ui.js       shared pieces: mastery bar, chips, score ring, key-point checklist
  cards.js    select-all / order cards: random draw, checking; question validation
  views/      one file per page: home, setup, play, daily, results, review, stats
  app.js      hash router + navbar
  team/       team tests: config.js (Supabase URL + key), db.js (REST calls),
              common.js, take.js (team.html), leader.js (leader.html)
team.html, leader.html  team tests
supabase/schema.sql     tables + access rules for team tests (run once in Supabase)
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
