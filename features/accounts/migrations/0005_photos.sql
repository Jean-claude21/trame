-- The photo a person gives of themselves (spec 119), small, and whether they want the faces of a
-- shared space in their bar.
create table account_photos (
  account_id uuid primary key references accounts (id) on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes bytea not null check (octet_length(bytes) <= 153600),
  -- Changes with each photo: its address does too, so that a browser can keep it.
  version text not null,
  given_at timestamptz not null default now()
);
alter table account_photos enable row level security;
alter table account_photos force row level security;
create policy account_photos_own on account_photos for all
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());

alter table accounts add column faces boolean not null default true;
