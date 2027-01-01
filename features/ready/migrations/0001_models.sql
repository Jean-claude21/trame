-- A topic given as a model (spec 111): its structure alone, never what it holds. Its id is the link.
create table models (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  app_id uuid not null,
  name text not null check (length(name) between 1 and 60),
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  created_at timestamptz not null default now(),
  -- Stopped, its link opens nothing.
  stopped_at timestamptz,
  taken int not null default 0
);
create index models_space on models (space_id, account_id);
alter table models enable row level security;
alter table models force row level security;
create policy models_read on models for select
  using (trame_is_system() or account_id = trame_account_id());
create policy models_system on models for all
  using (trame_is_system()) with check (trame_is_system());
