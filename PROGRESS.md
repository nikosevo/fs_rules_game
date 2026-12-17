# FS Rules Drill: project progress

Living checklist for the app itself. Your *study* progress (scores, misses,
mastery) lives in the browser; see "Where your results live" below.

_Last updated: 2026-12-10_

## Done

- [x] Static app: open `index.html`, no server, no build step except data (below)
- [x] Question bank: FS Rules 2027 v1.0 electrical, 426 questions (private `data/bank.json`); 10-question example bank (`data/bank.example.json`) for the public repo
- [x] Home: section cards grouped by chapter (EV 6.1, EV 6.3, …) with title, count, critical count, mastery bar, missed badge
- [x] Section filter/search on home
- [x] Navbar: Sections · Tests menu · Try again (miss count badge) · Stats · dark mode
- [x] Tests menu: by topic (BSPD, IMD, SDC, TSAL, AMS, …), by criticality, practice sets
- [x] Test setup: length 10/20/all, critical-only, shuffled/rule order, instant vs exam feedback
- [x] Test screen: progress bar (per-question green/red segments; plain fill above 60 questions), counter
- [x] Question types: multiple choice, true/false, recall (typed, auto-graded), select all, put in order
- [x] Instant feedback with explanation + rule reference; exam mode hides it until the end
- [x] Keyboard: 1–4 / A–D answer, Enter next, F flag, Ctrl/⌘+Enter reveal, Y/N grade
- [x] Resume an unfinished test after closing the tab
- [x] Results: score ring, verdict, per-criticality breakdown, list of misses with correct answers
- [x] Try again: every currently-missed question; retry just the misses from any result
- [x] Flag questions for later
- [x] Smart review: misses → new → least-known
- [x] Mastery model: new / learning / missed / mastered (right twice in a row) + Leitner box 0–5 stored per question
- [x] Stats v1: totals, weakest/strongest sections, per-chapter table, recent tests
- [x] Progress export/import as `.json`, reset
- [x] Typed-answer grading for recall questions (`js/grader.js`): key-point checklist (✓ / ~ / ✕); graded automatically, correct if no required key point is missing (✓ and ~ both count; wrong numbers are ✕). Hand-written `keypoints` for every recall question; tests in `tools/test_grader.js`

- [x] Full answer log (every answer: question, right/wrong, time) + wrong-in-a-row counter per question
- [x] At risk: critical question missed 3× in a row, or <50 % right after 4+ tries; cleared by 2 right in a row. Banner on Home, chip in tests, section on Try again, tile + "Most missed" table in Stats
- [x] Spaced repetition: review gaps of 1, 2, 4, 8, 16 days by Leitner box (`due` per question)
- [x] Daily training (`#/daily`, ~25 questions / ~12 min): at risk → misses (critical first) → due reviews → ≥5 new; one click, resumable, daily streak; results show at-risk cleared / added / still
- [x] Select all (`select_all`): tick every true statement; 6 cards per attempt with a random number (≥1) true, drawn per session. 53 paragraph/list recall questions converted (true statements + near-miss false ones)
- [x] Put in order (`order`): drag (or click / 1–0) the real steps into order, decoys mixed in, up to 10 cards; ↑ ↓ × per step. EV 6.1 start-up and EV 6.3 IMD fault converted. 28 recall questions stay typed (numbers, calculations, short facts)
- [x] Team tests on Supabase (`team.html`, `leader.html`, `supabase/schema.sql`): leader uploads a test JSON (settings: time limit, shuffle, show score/answers, instructions), opens/closes tests; team picks a test, writes a name, answers (draft kept in the browser, auto-submit at time-out, retry/download if sending fails); leader reads answers by person / by question, exports CSV/JSON, deletes. No login: the anon key + row-level-security policies (no editing submitted answers)

## Next up

- [ ] Stats v2: accuracy over time chart (from the answer log), daily-training calendar, per-topic breakdown, streak calendar, most-missed key points (each recall answer stores `hit` / `of`)
- [ ] Number drills: auto-generate questions from the numeric limits in answers (60 V, 500 Ω/V, 5 s, 80 kW…)
- [ ] "Which rule?" mode: show a requirement, answer with the rule number
- [ ] Mark a question as wrong/outdated from inside the test (to fix the bank later)
- [ ] Timed mode (scrutineering pressure)
- [ ] Support several banks (mechanical, business rules) with a bank switcher
- [ ] Team tests: a leader PIN or Supabase login so only the leader sees answers (today anyone with the page can)
- [ ] Team tests: keep a copy of the questions with each submission, so editing a test later can't misalign old answers

## Ideas parked

- Optional "Ask Claude" grading for recall answers (understands meaning; needs internet + API key)
- Confidence rating before revealing (catches lucky guesses)
- Diagram questions (SDC order, TSAL placement) with images in `data/img/`
- Print / PDF of your misses as a cheat sheet

## Where your results live

Browsers can't write files on their own, so results are saved automatically
in the browser's localStorage (key `fsrules.progress.v1`). They survive
closing the tab, but are tied to that browser and that folder path.

**Stats → Export progress** downloads them as a `.json` file (back up, or move
to another computer with Import). Per question it stores how often you saw it,
right/wrong counts, current streak, Leitner box and flag; plus every finished
test. That file is what future stats work will read.
