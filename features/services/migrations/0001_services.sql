-- What a service already brought into a collection (spec 092): the same row never makes a second entry,
-- even once its entry was deleted. A row kept by a Change that was undone may come again.
create table brought (
  space_id uuid not null references spaces (id) on delete cascade,
  type_id uuid not null references types (id) on delete cascade,
  source text not null check (length(source) <= 420),
  row_key text not null check (length(row_key) <= 420),
  -- Null while the row waits for the person's word.
  entry_id uuid,
  change_id uuid,
  seen_at timestamptz not null default now(),
  primary key (space_id, type_id, source, row_key)
);
alter table brought enable row level security;
alter table brought force row level security;
create policy brought_read on brought for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy brought_system on brought for all
  using (trame_is_system()) with check (trame_is_system());
