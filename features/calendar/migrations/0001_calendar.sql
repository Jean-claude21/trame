-- Calendar (spec 017): one link per account to the person's own calendar. Only the sealed refresh
-- token is kept; events are read on display and never stored.
create table calendar_links (
  account_id uuid primary key references accounts (id) on delete cascade,
  email text not null default '',
  sealed text not null,
  -- Set when the calendar's service refused the access for good: the person must reconnect.
  broken_at timestamptz,
  created_at timestamptz not null default now()
);

alter table calendar_links enable row level security;
alter table calendar_links force row level security;

create policy calendar_links_own on calendar_links for select
  using (trame_is_system() or account_id = trame_account_id());
create policy calendar_links_system on calendar_links for all
  using (trame_is_system()) with check (trame_is_system());
