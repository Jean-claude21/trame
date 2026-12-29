-- The agenda goes both ways (spec 050): one dated collection and the person's calendar follow each other.
alter table calendar_links add column writes boolean not null default false;

create table calendar_syncs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  type_id uuid not null references types (id) on delete cascade,
  field text not null,
  -- The person's own events come into the collection too.
  imports boolean not null default false,
  time_zone text not null default 'UTC',
  -- Where the calendar's service left off, so a read brings only what changed.
  cursor text,
  -- The service tells Trame that something changed: this door, its secret, and until when.
  channel uuid,
  channel_resource text,
  channel_expires timestamptz,
  last_at timestamptz,
  problem text,
  created_at timestamptz not null default now(),
  unique (account_id, type_id)
);
-- One entry, one event, and what each looked like when they last agreed.
create table calendar_mirrors (
  sync_id uuid not null references calendar_syncs (id) on delete cascade,
  entry_id uuid not null,
  event_id text not null,
  entry_stamp text not null,
  event_stamp text not null,
  imported boolean not null default false,
  -- Its event was removed on the other side: it is not written again until the entry changes.
  gone boolean not null default false,
  primary key (sync_id, entry_id),
  unique (sync_id, event_id)
);

alter table calendar_syncs enable row level security;
alter table calendar_syncs force row level security;
create policy calendar_syncs_own on calendar_syncs for select
  using (trame_is_system() or account_id = trame_account_id());
create policy calendar_syncs_system on calendar_syncs for all
  using (trame_is_system()) with check (trame_is_system());
alter table calendar_mirrors enable row level security;
alter table calendar_mirrors force row level security;
create policy calendar_mirrors_own on calendar_mirrors for select
  using (trame_is_system() or exists (
    select 1 from calendar_syncs s where s.id = sync_id and s.account_id = trame_account_id()));
create policy calendar_mirrors_system on calendar_mirrors for all
  using (trame_is_system()) with check (trame_is_system());
