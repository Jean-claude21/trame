-- The tidy copy of a space in a person's Drive (spec 063): which file is which sheet, and what it held,
-- so that only what changed is written again.
create table drive_copies (
  space_id uuid not null references spaces (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- The entry or the skill the sheet is about, or 'readme'.
  sheet text not null,
  ref text not null,
  place text not null,
  hash text not null,
  primary key (space_id, account_id, sheet)
);
alter table drive_copies enable row level security;
alter table drive_copies force row level security;
create policy drive_copies_own on drive_copies
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
