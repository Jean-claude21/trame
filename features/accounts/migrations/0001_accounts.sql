-- Accounts by e-mail and password, their sessions and password resets (spec 002).

create table accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null,
  password_hash text not null,
  name text,
  role text not null default 'member' check (role in ('member', 'admin')),
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  terms_version text not null,
  terms_accepted_at timestamptz not null
);
-- One account per address, whatever its case.
create unique index accounts_email on accounts (lower(email));

-- Only the SHA-256 of a session token is kept: a leaked table opens no session.
create table sessions (
  token_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_account on sessions (account_id);

-- A reset link: only its SHA-256 is kept; used once, within the hour.
create table password_resets (
  token_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index password_resets_account on password_resets (account_id);

-- In their own scope a person may change only their name, language and accepted terms.
create or replace function accounts_guard() returns trigger
  language plpgsql
  as $$
begin
  if not trame_is_system() and (
    new.id is distinct from old.id or new.created_at is distinct from old.created_at
    or new.email is distinct from old.email or new.password_hash is distinct from old.password_hash
    or new.role is distinct from old.role
  ) then
    raise exception 'only the name, language and terms of an account can change in an account scope'
      using errcode = '42501';
  end if;
  return new;
end $$;
create trigger accounts_guard before update on accounts
  for each row execute function accounts_guard();

alter table accounts enable row level security;
alter table accounts force row level security;
alter table sessions enable row level security;
alter table sessions force row level security;
alter table password_resets enable row level security;
alter table password_resets force row level security;

create policy accounts_read on accounts for select
  using (trame_is_system() or id = trame_account_id());
create policy accounts_update on accounts for update
  using (trame_is_system() or id = trame_account_id())
  with check (trame_is_system() or id = trame_account_id());
create policy accounts_insert on accounts for insert with check (trame_is_system());
create policy accounts_delete on accounts for delete using (trame_is_system());

create policy sessions_system on sessions for all
  using (trame_is_system()) with check (trame_is_system());
create policy password_resets_system on password_resets for all
  using (trame_is_system()) with check (trame_is_system());
