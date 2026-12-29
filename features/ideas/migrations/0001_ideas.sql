-- What Trame proposes to a person (spec 083): theirs alone, even found in a shared space. A refusal is
-- kept, so the same idea never comes back.
create table ideas (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  why text not null check (length(why) between 1 and 400),
  proof text not null check (length(proof) between 1 and 400),
  act text not null check (length(act) between 1 and 600),
  source text not null default '' check (length(source) <= 80),
  state text not null default 'new' check (state in ('new', 'yes', 'no', 'later')),
  -- When it was last put to them; an answer « later » moves it ahead.
  asked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index ideas_account on ideas (account_id, asked_at desc);

alter table ideas enable row level security;
alter table ideas force row level security;
create policy ideas_own on ideas for select
  using (trame_is_system() or account_id = trame_account_id());
create policy ideas_system on ideas for all
  using (trame_is_system()) with check (trame_is_system());
