-- Files (spec 008): the person's Drive link, held uploads, and the files of a space.

-- One Drive per account. The refresh token is sealed by the vault, bound to the account.
create table drive_links (
  account_id uuid primary key references accounts (id) on delete cascade,
  email text not null default '',
  sealed text not null,
  created_at timestamptz not null default now()
);

-- An original already stored in someone's Drive, waiting for the Change that makes it a file.
create table uploads (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  mime text not null,
  size bigint not null check (size >= 0),
  sha256 text not null,
  store text not null check (store in ('drive', 'local')),
  ref text not null,
  link text not null default '',
  path text not null,
  text text not null default '',
  used_at timestamptz
);
create index uploads_space on uploads (space_id, created_at);

create table files (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  owner_id uuid references accounts (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  mime text not null,
  size bigint not null check (size >= 0),
  sha256 text not null,
  store text not null check (store in ('drive', 'local')),
  ref text not null,
  link text not null default '',
  path text not null,
  text text not null default '',
  versions jsonb not null default '[]'::jsonb check (jsonb_typeof(versions) = 'array'),
  missing_since timestamptz,
  forgotten_at timestamptz
);
-- The fingerprint: one live file per content in a space.
create unique index files_fingerprint on files (space_id, sha256) where forgotten_at is null;
create index files_space on files (space_id, created_at);

alter table drive_links enable row level security;
alter table drive_links force row level security;
alter table uploads enable row level security;
alter table uploads force row level security;
alter table files enable row level security;
alter table files force row level security;

create policy drive_links_own on drive_links for select
  using (trame_is_system() or account_id = trame_account_id());
create policy drive_links_system on drive_links for all
  using (trame_is_system()) with check (trame_is_system());

create policy uploads_own on uploads for select
  using (trame_is_system() or account_id = trame_account_id());
create policy uploads_system on uploads for all
  using (trame_is_system()) with check (trame_is_system());

create policy files_read on files for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy files_system on files for all
  using (trame_is_system()) with check (trame_is_system());
