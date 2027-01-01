-- Who can do a thing (spec 106): what the AI said once of this title, so that it is not asked again.
-- It is the person's alone and changes nothing of the space, so it stands beside the single pipe.
create table day_hands (
  account_id uuid not null references accounts (id) on delete cascade,
  entry_id uuid not null references entries (id) on delete cascade,
  -- What was read: another title, or other services, is asked again.
  mark text not null,
  who text not null check (who in ('you', 'trame', 'both')),
  -- What Trame would do, in the person's words.
  how text not null default '' check (length(how) <= 200),
  primary key (account_id, entry_id)
);
alter table day_hands enable row level security;
alter table day_hands force row level security;
create policy day_hands_own on day_hands for all
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
