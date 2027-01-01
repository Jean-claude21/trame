-- What people asked for and nothing could do (spec 102): the need alone, kept after their yes.
create table needs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  -- The need in a few plain words, in English, so that the same one is counted once.
  need text not null check (length(need) between 3 and 80),
  created_at timestamptz not null default now(),
  -- When it became possible: those who asked were told then.
  met_at timestamptz
);
create unique index needs_once on needs (account_id, lower(need)) where met_at is null;
alter table needs enable row level security;
alter table needs force row level security;
create policy needs_own on needs for all
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
