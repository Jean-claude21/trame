-- Filing habits (spec 072): how a person likes their things filed in a space, one short sentence each.
-- They belong to that person alone, seen, corrected and removed in the settings: a preference, not
-- something of the space, so they are written beside the single pipe.

create table habits (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  text text not null check (length(text) between 1 and 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index habits_owner on habits (account_id, space_id);

alter table habits enable row level security;
alter table habits force row level security;

create policy habits_own on habits for all
  using (trame_is_system() or (account_id = trame_account_id() and trame_member_role(space_id) is not null))
  with check (trame_is_system() or (account_id = trame_account_id() and trame_member_role(space_id) is not null));
