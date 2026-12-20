-- Routines (spec 014, D-014): the only thing in Trame that acts by itself. Written through a
-- Change (routine.create / update / delete), woken on the hour by a computed clock.
create table routines (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  -- The person it speaks to: the author of the Change that created it.
  account_id uuid not null references accounts (id) on delete cascade,
  schedule jsonb not null,
  action jsonb not null,
  channel text not null check (channel in ('email', 'chat')),
  time_zone text not null,
  paused boolean not null default false,
  next_run_at timestamptz,
  last_run_at timestamptz,
  last_state text check (last_state in ('sent', 'nothing', 'failed')),
  last_detail text,
  created_at timestamptz not null default now()
);
create index routines_due on routines (next_run_at) where not paused;

-- What a routine said in the person's chat, until their assistant has shown it.
create table routine_messages (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references routines (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index routine_messages_unread on routine_messages (account_id) where read_at is null;

alter table routines enable row level security;
alter table routines force row level security;
alter table routine_messages enable row level security;
alter table routine_messages force row level security;

create policy routines_read on routines for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy routines_system on routines for all
  using (trame_is_system()) with check (trame_is_system());
create policy routine_messages_read on routine_messages for select
  using (trame_is_system() or account_id = trame_account_id());
create policy routine_messages_system on routine_messages for all
  using (trame_is_system()) with check (trame_is_system());
