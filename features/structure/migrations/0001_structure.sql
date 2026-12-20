-- Structure of a space: apps, and types with their fields (spec 004). Writes go through Trame
-- (system scope) after the role check; members read under row level security.

create table apps (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 60),
  description text not null default '',
  hue int not null default 250 check (hue between 0 and 359),
  position int not null default 0
);
create index apps_space on apps (space_id);

-- Fields live in one checked JSON array: the domain validates them; history keeps before / after.
create table types (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  app_id uuid references apps (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 60),
  aliases text[] not null default '{}',
  description text not null default '',
  fields jsonb not null check (jsonb_typeof(fields) = 'array'),
  -- When the person kept two close types, the reason they gave.
  kept_reason text
);
create index types_space on types (space_id);

alter table apps enable row level security;
alter table apps force row level security;
alter table types enable row level security;
alter table types force row level security;

create policy apps_read on apps for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy apps_system on apps for all
  using (trame_is_system()) with check (trame_is_system());
create policy types_read on types for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy types_system on types for all
  using (trame_is_system()) with check (trame_is_system());
