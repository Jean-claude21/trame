-- The computer Trame holds for a person (spec 113): which machine, and until when it is paid.
create table computers (
  account_id uuid primary key references accounts (id) on delete cascade,
  machine text not null,
  -- What opens the machine, sealed: never given to anyone.
  sealed text not null,
  counted_to timestamptz not null default now(),
  used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- A program run there, and what it gave. The files themselves stay on the computer.
create table computer_runs (
  id uuid primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  talk_id uuid,
  -- The work in steps it was done for.
  work_id uuid,
  name text not null,
  code text not null,
  state text not null default 'next' check (state in ('next', 'running', 'done', 'failed', 'stopped')),
  why text,
  said text not null default '',
  files jsonb not null default '[]',
  seconds integer not null default 0,
  -- The conversation went on without it: its end is told there.
  tell boolean not null default false,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index computer_runs_mine on computer_runs (account_id, created_at desc);
create index computer_runs_work on computer_runs (work_id) where work_id is not null;
create index computer_runs_open on computer_runs (state) where state in ('next', 'running');

alter table computers enable row level security;
alter table computers force row level security;
create policy computers_own on computers using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
alter table computer_runs enable row level security;
alter table computer_runs force row level security;
create policy computer_runs_own on computer_runs
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
