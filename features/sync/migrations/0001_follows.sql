-- One engine for every tool (spec 110): a list of a space and a place of a tool, kept in step.
create table follows (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  type_id uuid not null references types (id) on delete cascade,
  tool text not null,
  place text not null,
  place_name text not null default '',
  way text not null check (way in ('reference', 'copy', 'follow')),
  -- What changes here goes back there.
  sends boolean not null default false,
  -- What appears there comes here too.
  brings boolean not null default true,
  -- The tool's details, each with the key of the list's field that holds it.
  fields jsonb not null default '{}',
  time_zone text not null default 'UTC',
  -- Where the last read left off, so that the next one brings only what changed.
  cursor text,
  -- The service says that something changed: this door, its name there, and until when.
  channel uuid,
  channel_resource text,
  channel_expires timestamptz,
  last_at timestamptz,
  problem text,
  problem_at timestamptz,
  -- Stopped: what came stays known, so that starting again makes no double.
  stopped_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, type_id, tool, place)
);
-- One original, its entry, and what each side looked like when they last agreed.
create table originals (
  follow_id uuid not null references follows (id) on delete cascade,
  entry_id uuid not null,
  item text not null,
  link text,
  born text not null check (born in ('here', 'there')),
  -- live; gone: no longer there; left: no longer here.
  state text not null default 'live' check (state in ('live', 'gone', 'left')),
  here jsonb not null default '{}',
  there jsonb not null default '{}',
  -- The last version read there, even when it is not agreed on yet.
  seen jsonb not null default '{}',
  -- The details changed on both sides, until the person chooses.
  clashes text[] not null default '{}',
  -- The entry's version when the sync last wrote it: the same one means nobody worked on it.
  version int not null default 0,
  primary key (follow_id, entry_id),
  unique (follow_id, item)
);
create index originals_entry on originals (entry_id);
-- The key a person made in a tool for this, sealed.
create table follow_keys (
  account_id uuid not null references accounts (id) on delete cascade,
  tool text not null,
  sealed text not null,
  created_at timestamptz not null default now(),
  primary key (account_id, tool)
);

alter table follows enable row level security;
alter table follows force row level security;
create policy follows_own on follows for select
  using (trame_is_system() or account_id = trame_account_id());
create policy follows_system on follows for all
  using (trame_is_system()) with check (trame_is_system());
alter table originals enable row level security;
alter table originals force row level security;
create policy originals_own on originals for select
  using (trame_is_system() or exists (
    select 1 from follows f where f.id = follow_id and f.account_id = trame_account_id()));
create policy originals_system on originals for all
  using (trame_is_system()) with check (trame_is_system());
alter table follow_keys enable row level security;
alter table follow_keys force row level security;
create policy follow_keys_system on follow_keys for all
  using (trame_is_system()) with check (trame_is_system());
