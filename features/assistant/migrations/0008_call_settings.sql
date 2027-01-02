-- How a person likes their calls (spec 129): only what they changed; the rest follows Trame.
create table call_settings (
  account_id uuid primary key references accounts (id) on delete cascade,
  chosen jsonb not null default '{}',
  changed_at timestamptz not null default now()
);
alter table call_settings enable row level security;
alter table call_settings force row level security;
create policy call_settings_own on call_settings for select
  using (trame_is_system() or account_id = trame_account_id());
create policy call_settings_system on call_settings for all
  using (trame_is_system()) with check (trame_is_system());
