-- FS Rules Drill · team tests
-- Run once in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run again (e.g. after an update of this file): it never deletes data.
--
-- Two tables:
--   tests        one row per uploaded test (the whole test JSON lives in `questions` + `settings`)
--   submissions  one row per person per attempt (their answers as JSON)
--
-- There is no login. The pages use the project's public anon / publishable key, and the
-- policies below decide what that key may do:
--   tests:        list, read, upload, replace, open/close, delete
--   submissions:  submit, read, delete — but never edit a submitted answer
-- So anyone who has the page can also read the results. Fine for a team that trusts each
-- other; don't put anything secret in a test.

-- ---------------------------------------------------------------- tables

create table if not exists public.tests (
  id             text primary key
                 check (id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),           -- used in links: lowercase, digits, - _
  title          text not null check (char_length(title) between 1 and 200),
  settings       jsonb not null default '{}'::jsonb
                 check (jsonb_typeof(settings) = 'object'),
  questions      jsonb not null
                 check (jsonb_typeof(questions) = 'array' and octet_length(questions::text) < 2000000),
  question_count int generated always as (jsonb_array_length(questions)) stored,
  is_open        boolean not null default true,                       -- closed tests are hidden from the list
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.submissions (
  id          uuid primary key default gen_random_uuid(),
  test_id     text not null references public.tests (id) on delete cascade,   -- deleting a test deletes its results
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  answers     jsonb not null
              check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) < 500000),
  score       int,          -- auto-checked questions right (a hint; typed answers need a human)
  total       int,          -- auto-checkable questions
  started_at  timestamptz,
  finished_at timestamptz not null default now(),
  timed_out   boolean not null default false
);

create index if not exists submissions_test_idx on public.submissions (test_id, finished_at desc);

-- ---------------------------------------------------------------- access (no login)

alter table public.tests       enable row level security;
alter table public.submissions enable row level security;

drop policy if exists "tests: read"   on public.tests;
drop policy if exists "tests: upload" on public.tests;
drop policy if exists "tests: change" on public.tests;
drop policy if exists "tests: delete" on public.tests;
create policy "tests: read"   on public.tests for select to anon, authenticated using (true);
create policy "tests: upload" on public.tests for insert to anon, authenticated with check (true);
create policy "tests: change" on public.tests for update to anon, authenticated using (true) with check (true);
create policy "tests: delete" on public.tests for delete to anon, authenticated using (true);

drop policy if exists "submissions: read"   on public.submissions;
drop policy if exists "submissions: submit" on public.submissions;
drop policy if exists "submissions: delete" on public.submissions;
create policy "submissions: read"   on public.submissions for select to anon, authenticated using (true);
create policy "submissions: submit" on public.submissions for insert to anon, authenticated with check (true);
create policy "submissions: delete" on public.submissions for delete to anon, authenticated using (true);
-- no update policy on submissions: once submitted, answers can't be changed

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.tests to anon, authenticated;
grant select, insert, delete on public.submissions to anon, authenticated;
revoke update on public.submissions from anon, authenticated;
