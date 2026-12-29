-- A person's own AI (spec 089): the key is sealed, never shown again, and what it costs is counted
-- apart from Trame's day, against the limit the person set.
create table own_ai (
  account_id uuid primary key references accounts (id) on delete cascade,
  maker text not null,
  model text not null,
  sealed text not null,
  -- The last characters of the key, to recognise it.
  ends text not null,
  -- Millionths of a dollar a day.
  daily_limit bigint not null check (daily_limit > 0),
  -- Why it was last refused; null while it answers.
  broken text,
  created_at timestamptz not null default now()
);

alter table own_ai enable row level security;
alter table own_ai force row level security;
create policy own_ai_own on own_ai for select
  using (trame_is_system() or account_id = trame_account_id());
create policy own_ai_system on own_ai for all
  using (trame_is_system()) with check (trame_is_system());

alter table assistant_days add column own_cost bigint not null default 0;
