-- A routine made of rules (spec 104): what wakes it, its conditions, its steps, how far it may go.
alter table routines drop constraint routines_action_kind;
alter table routines add constraint routines_action_kind check (
  action->>'kind' in ('remind', 'skill', 'create', 'ask', 'tidy', 'copy', 'morning', 'ideas', 'bring', 'act', 'rule'));
-- Turned on only after a trial, whose findings are kept to be read again.
alter table routines add column tried_at timestamptz;
alter table routines add column tried jsonb;
-- How many times in a row the person agreed to what it was about to do.
alter table routines add column trust int not null default 0;
-- Turned on then: what happened before is the past. And until when what happened was looked at.
alter table routines add column on_at timestamptz;
alter table routines add column seen_at timestamptz;

-- What woke it, each thing once for good, and what became of it.
create table routine_events (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references routines (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  key text not null check (length(key) <= 300),
  title text not null default '',
  about jsonb not null default '{}',
  chain uuid[] not null default '{}',
  -- Done by a work; judged no; held for the person's word; left by them; could not begin.
  state text not null check (state in ('started', 'no', 'held', 'left', 'failed')),
  why text,
  work_id uuid,
  created_at timestamptz not null default now(),
  unique (routine_id, key)
);
create index routine_events_held on routine_events (account_id) where state = 'held';
alter table routine_events enable row level security;
alter table routine_events force row level security;
create policy routine_events_own on routine_events for select
  using (trame_is_system() or account_id = trame_account_id());
create policy routine_events_system on routine_events for all
  using (trame_is_system()) with check (trame_is_system());
