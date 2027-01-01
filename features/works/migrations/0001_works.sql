-- Work in steps (spec 103): what is being done for a person, written down before and after each step.
create table works (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  origin text not null check (origin in ('chat', 'routine')),
  -- The conversation or the routine it answers to; either may be erased meanwhile.
  origin_id uuid,
  -- The same cause never starts two works.
  key text unique,
  time_zone text not null default 'UTC',
  steps jsonb not null,
  state text not null default 'running'
    check (state in ('running', 'waiting', 'done', 'failed', 'stopped')),
  -- Why it waits or failed: a code, never what a service answered.
  detail text,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index works_account on works (account_id, created_at desc);
create index works_open on works (state) where state in ('running', 'waiting');

-- One doing of one step: several when a step is done for each of a list.
create table work_units (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references works (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  step int not null,
  item int not null,
  input jsonb not null,
  state text not null default 'next'
    check (state in ('next', 'running', 'waiting', 'unsure', 'done', 'failed', 'skipped')),
  tries int not null default 0,
  -- The call to a service that waits for the person's word.
  call_id uuid,
  result text,
  detail text,
  ended_at timestamptz,
  unique (work_id, step, item)
);
create index work_units_call on work_units (call_id) where state = 'waiting';

alter table works enable row level security;
alter table works force row level security;
alter table work_units enable row level security;
alter table work_units force row level security;
create policy works_own on works for select
  using (trame_is_system() or account_id = trame_account_id());
create policy works_system on works for all
  using (trame_is_system()) with check (trame_is_system());
create policy work_units_own on work_units for select
  using (trame_is_system() or account_id = trame_account_id());
create policy work_units_system on work_units for all
  using (trame_is_system()) with check (trame_is_system());
