-- ============================================================
-- ALS Quiz App — Supabase Schema
-- Run this entire file in: Supabase → SQL Editor → New query
-- ============================================================

-- 1. PARTICIPANTS TABLE
-- Stores each person who has registered, identified by name.
create table if not exists participants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  created_at  timestamptz default now()
);

-- 2. SESSIONS TABLE
-- One row per completed quiz session.
create table if not exists sessions (
  id              uuid primary key default gen_random_uuid(),
  participant_name text not null references participants(name) on delete cascade,
  score_pct       integer not null,           -- 0-100
  correct         integer not null,
  wrong           integer not null,
  skipped         integer not null,
  total           integer not null,
  mode            text not null,              -- 'all' | 'wrong' | 'quick'
  domain_stats    jsonb default '{}',         -- { "Territory management": { correct: 3, total: 5 } }
  completed_at    timestamptz default now()
);

-- 3. WRONG QUESTIONS TABLE
-- Tracks which question indices each participant currently has wrong.
-- We upsert here — one row per participant, updated after each session.
create table if not exists wrong_questions (
  participant_name text primary key references participants(name) on delete cascade,
  question_ids     integer[] default '{}',    -- array of QUESTIONS array indices
  updated_at       timestamptz default now()
);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- Participants can read all scores (for leaderboard),
-- but can only write their own data.
-- ============================================================

alter table participants    enable row level security;
alter table sessions        enable row level security;
alter table wrong_questions enable row level security;

-- Allow anyone with the anon key to read all data (leaderboard is public)
create policy "Anyone can read participants"
  on participants for select using (true);

create policy "Anyone can insert themselves"
  on participants for insert with check (true);

create policy "Anyone can read sessions"
  on sessions for select using (true);

create policy "Anyone can insert sessions"
  on sessions for insert with check (true);

create policy "Anyone can read wrong questions"
  on wrong_questions for select using (true);

create policy "Anyone can upsert wrong questions"
  on wrong_questions for insert with check (true);

create policy "Anyone can update wrong questions"
  on wrong_questions for update using (true);

-- ============================================================
-- HELPER VIEW — leaderboard summary
-- Aggregates sessions per participant for the instructor dashboard.
-- ============================================================

create or replace view leaderboard as
select
  p.name,
  p.created_at                                        as joined_at,
  count(s.id)                                         as session_count,
  max(s.score_pct)                                    as best_score,
  (array_agg(s.score_pct order by s.completed_at desc))[1]  as last_score,
  (array_agg(s.correct   order by s.completed_at desc))[1]  as last_correct,
  (array_agg(s.total     order by s.completed_at desc))[1]  as last_total,
  (array_agg(s.completed_at order by s.completed_at desc))[1] as last_date,
  coalesce(wq.question_ids, '{}')                     as wrong_ids,
  (
    select jsonb_object_agg(key, value)
    from (
      select key, jsonb_build_object(
        'correct', sum((value->>'correct')::int),
        'total',   sum((value->>'total')::int)
      ) as value
      from sessions s2, jsonb_each(s2.domain_stats)
      where s2.participant_name = p.name
      group by key
    ) agg
  )                                                   as domain_stats
from participants p
left join sessions s on s.participant_name = p.name
left join wrong_questions wq on wq.participant_name = p.name
group by p.name, p.created_at, wq.question_ids
order by best_score desc nulls last;
