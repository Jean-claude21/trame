-- The person's assistant reaches Trame with OAuth (spec 012, D-012). Secrets are kept hashed only.

-- Clients register themselves (dynamic client registration); a name and their return addresses.
create table oauth_clients (
  id text primary key,
  name text not null,
  redirect_uris text[] not null,
  created_at timestamptz not null default now()
);

-- An authorization waiting for the person's consent in the console (ten minutes).
create table oauth_requests (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references oauth_clients (id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  state text,
  created_at timestamptz not null default now()
);

-- What the person granted to one client: renewed by a rotating refresh token.
create table oauth_grants (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references oauth_clients (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  refresh_hash text unique,
  -- What the assistant may do, never beyond the person's role in a space (D-012).
  access text not null default 'edit' check (access in ('edit', 'propose', 'read')),
  paused_at timestamptz,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index oauth_grants_account on oauth_grants (account_id);

-- One-use codes (ten minutes) and access tokens (one hour), both hashed.
create table oauth_codes (
  code_hash text primary key,
  grant_id uuid not null references oauth_grants (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
create table oauth_tokens (
  token_hash text primary key,
  grant_id uuid not null references oauth_grants (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  expires_at timestamptz not null
);
create index oauth_tokens_grant on oauth_tokens (grant_id);

alter table oauth_clients enable row level security;
alter table oauth_clients force row level security;
alter table oauth_requests enable row level security;
alter table oauth_requests force row level security;
alter table oauth_grants enable row level security;
alter table oauth_grants force row level security;
alter table oauth_codes enable row level security;
alter table oauth_codes force row level security;
alter table oauth_tokens enable row level security;
alter table oauth_tokens force row level security;
-- Clients and pending requests belong to nobody yet: the system role only.
create policy oauth_clients_system on oauth_clients for all
  using (trame_is_system()) with check (trame_is_system());
create policy oauth_requests_system on oauth_requests for all
  using (trame_is_system()) with check (trame_is_system());
create policy oauth_grants_own on oauth_grants for all
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
create policy oauth_codes_own on oauth_codes for all
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
create policy oauth_tokens_own on oauth_tokens for all
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
