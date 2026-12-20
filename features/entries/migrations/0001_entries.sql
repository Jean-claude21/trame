-- Entries and Changes: the single pipe (spec 005). Every write is a Change; entries are never
-- removed, only marked deleted, so any Change can be undone.

create table changes (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  state text not null check (state in ('proposed', 'applied', 'refused', 'undone')),
  -- Who: the account behind it, and the agent that acted for it when there is one.
  account_id uuid references accounts (id) on delete set null,
  actor text not null,
  agent text,
  via text not null check (via in ('console', 'chat', 'messenger', 'api', 'routine')),
  said text not null default '',
  ops jsonb not null,
  effects jsonb not null default '[]',
  decided_by uuid references accounts (id) on delete set null,
  decided_at timestamptz,
  undone_by uuid references accounts (id) on delete set null,
  undone_at timestamptz
);
create index changes_space on changes (space_id, created_at desc);
create index changes_proposed on changes (space_id) where state = 'proposed';
create index changes_effects on changes using gin (effects jsonb_path_ops);

create table entries (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  -- Null: a note. A type removed later leaves its entries as notes, values kept.
  type_id uuid references types (id) on delete set null,
  values jsonb not null default '{}',
  provenance jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version int not null default 1,
  created_by uuid references changes (id) on delete set null
);
create index entries_type on entries (space_id, type_id) where deleted_at is null;

alter table changes enable row level security;
alter table changes force row level security;
alter table entries enable row level security;
alter table entries force row level security;

create policy changes_read on changes for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy changes_system on changes for all
  using (trame_is_system()) with check (trame_is_system());
create policy entries_read on entries for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy entries_system on entries for all
  using (trame_is_system()) with check (trame_is_system());
