-- Spec 130: a source that opens on its own page, and one entry for several proofs.
-- What is older than this is not brought.
alter table follows add column since date;
-- Something there that may be an entry already here: it waits for the person's word, kept afterwards.
create table doubts (
  follow_id uuid not null references follows (id) on delete cascade,
  item text not null,
  link text,
  seen jsonb not null default '{}',
  entries uuid[] not null default '{}',
  -- The entry it is, or « new » when it is another one; null while it waits.
  answer text,
  created_at timestamptz not null default now(),
  primary key (follow_id, item)
);
alter table doubts enable row level security;
alter table doubts force row level security;
create policy doubts_own on doubts for select
  using (trame_is_system() or exists (
    select 1 from follows f where f.id = follow_id and f.account_id = trame_account_id()));
create policy doubts_system on doubts for all
  using (trame_is_system()) with check (trame_is_system());
