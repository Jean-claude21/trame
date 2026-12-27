-- A part of a space shown to one person who is not a member of it (spec 086).
create table shares (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  kind text not null check (kind in ('app', 'type', 'view', 'entry')),
  target uuid not null,
  -- The fields shown, by collection: what is not named here never leaves the space.
  fields jsonb not null check (jsonb_typeof(fields) = 'object'),
  email text not null,
  access text not null check (access in ('read', 'edit')),
  -- It is read with the eyes of who shares: their conditions (« me ») and their day.
  shared_by uuid not null references accounts (id) on delete cascade,
  time_zone text not null default 'UTC',
  created_at timestamptz not null default now(),
  -- Only the SHA-256 of each link; they open for the invited address, for seven days.
  link_hashes text[] not null default '{}',
  expires_at timestamptz not null,
  account_id uuid references accounts (id) on delete cascade,
  accepted_at timestamptz
);
create unique index shares_once on shares (space_id, kind, target, lower(email));
create index shares_account on shares (account_id);

alter table shares enable row level security;
alter table shares force row level security;
create policy shares_read on shares for select
  using (trame_is_system() or account_id = trame_account_id() or trame_member_role(space_id) = 'owner');
create policy shares_system on shares for all
  using (trame_is_system()) with check (trame_is_system());
