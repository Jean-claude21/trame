-- Devices (spec 038, D-040): the browsers a person receives their reminders on. The address and the
-- keys come from the browser; what is sent is encrypted for it alone.
create table devices (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  label text not null,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
create index devices_account on devices (account_id);

alter table devices enable row level security;
alter table devices force row level security;
create policy devices_own on devices
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
