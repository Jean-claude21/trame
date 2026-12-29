-- Continue with Google (spec 060): which Google account opens which Trame account.
create table identities (
  -- Google's own identifier of the person, which never changes; the address may.
  sub text primary key,
  account_id uuid not null unique references accounts (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

-- Someone Google vouched for, who must still accept the terms or prove the account is theirs. Only
-- the SHA-256 of the token is kept; it lives a quarter of an hour and is spent once.
create table identity_arrivals (
  token_hash text primary key,
  sub text not null,
  email text not null,
  name text,
  expires_at timestamptz not null
);

alter table identities enable row level security;
alter table identities force row level security;
alter table identity_arrivals enable row level security;
alter table identity_arrivals force row level security;

create policy identities_read on identities for select
  using (trame_is_system() or account_id = trame_account_id());
create policy identities_write on identities for all
  using (trame_is_system()) with check (trame_is_system());
create policy identity_arrivals_system on identity_arrivals for all
  using (trame_is_system()) with check (trame_is_system());
