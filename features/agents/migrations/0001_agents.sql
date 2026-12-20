-- Agents (spec 016, D-016): outside programs with a limited key of one space. Only the key's
-- SHA-256 is kept; its last four characters help the person recognise it.
create table agents (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  -- Who gave the key: the agent never goes beyond this person's role.
  account_id uuid not null references accounts (id) on delete cascade,
  name text not null,
  key_hash text not null unique,
  key_tail text not null,
  rights jsonb not null default '{}',
  daily_limit int not null default 100 check (daily_limit > 0),
  wake_url text,
  paused boolean not null default false,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index agents_space on agents (space_id);

-- Calls of the day, counted by the gestures.
create table agent_usage (
  agent_id uuid not null references agents (id) on delete cascade,
  day date not null,
  calls int not null default 0,
  primary key (agent_id, day)
);

-- A routine's call to an agent: its address gets the id, the agent reads the words with its key.
create table agent_wakes (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references agents (id) on delete cascade,
  routine_id uuid,
  text text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table agents enable row level security;
alter table agents force row level security;
alter table agent_usage enable row level security;
alter table agent_usage force row level security;
alter table agent_wakes enable row level security;
alter table agent_wakes force row level security;

create policy agents_read on agents for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy agents_system on agents for all
  using (trame_is_system()) with check (trame_is_system());
create policy agent_usage_read on agent_usage for select
  using (trame_is_system() or exists (
    select 1 from agents a where a.id = agent_id and trame_member_role(a.space_id) is not null));
create policy agent_usage_system on agent_usage for all
  using (trame_is_system()) with check (trame_is_system());
create policy agent_wakes_system on agent_wakes for all
  using (trame_is_system()) with check (trame_is_system());
