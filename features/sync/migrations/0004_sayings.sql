-- Spec 135: what the person said of the lines of a tool that are alike: their name, what they are.
create table sayings (
  account_id uuid not null references accounts (id) on delete cascade,
  tool text not null,
  -- A fingerprint made by the tool's adapter, never the words themselves.
  alike text not null,
  name text,
  sort text,
  said_at timestamptz not null default now(),
  primary key (account_id, tool, alike)
);
alter table sayings enable row level security;
alter table sayings force row level security;
create policy sayings_own on sayings for select
  using (trame_is_system() or account_id = trame_account_id());
create policy sayings_system on sayings for all
  using (trame_is_system()) with check (trame_is_system());
-- A question without any entry beside it: what is this? Asked once for all those alike.
alter table doubts add column alike text;
