-- Spaces, their members and invitations (spec 003, D6). Security per space for every later table.

create table spaces (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 80),
  kind text not null check (kind in ('personal', 'shared')),
  created_by uuid not null references accounts (id) on delete cascade
);
-- One personal space per account.
create unique index spaces_personal on spaces (created_by) where kind = 'personal';

create table members (
  space_id uuid not null references spaces (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  role text not null check (role in ('read', 'propose', 'edit', 'owner')),
  joined_at timestamptz not null default now(),
  primary key (space_id, account_id)
);
create index members_account on members (account_id);

-- An invitation: only the SHA-256 of its link is kept; used once, within seven days.
create table invitations (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  email text not null,
  role text not null check (role in ('read', 'propose', 'edit')),
  token_hash text not null unique,
  invited_by uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  declined_at timestamptz
);
create index invitations_space on invitations (space_id);

-- The role of the current account in a space, or null. It reads only the account's own membership,
-- which the members policy shows, so policies of every table of a space can call it safely.
create or replace function trame_member_role(space uuid) returns text
  language sql stable
  as $$
    select role from members where space_id = space and account_id = trame_account_id()
  $$;

alter table spaces enable row level security;
alter table spaces force row level security;
alter table members enable row level security;
alter table members force row level security;
alter table invitations enable row level security;
alter table invitations force row level security;

-- A person sees the spaces they belong to and their own memberships. The other members of a space
-- are listed by Trame after checking the membership; every change goes through Trame (system).
create policy spaces_read on spaces for select
  using (trame_is_system() or trame_member_role(id) is not null);
create policy spaces_system on spaces for all
  using (trame_is_system()) with check (trame_is_system());
create policy members_read on members for select
  using (trame_is_system() or account_id = trame_account_id());
create policy members_system on members for all
  using (trame_is_system()) with check (trame_is_system());
create policy invitations_read on invitations for select
  using (trame_is_system() or trame_member_role(space_id) = 'owner');
create policy invitations_system on invitations for all
  using (trame_is_system()) with check (trame_is_system());
