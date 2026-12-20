-- What Trame does with a type (rules) and the saved views of an app (spec 007).

alter table types
  add column rules jsonb not null default '{}'::jsonb check (jsonb_typeof(rules) = 'object');

create table views (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  app_id uuid not null references apps (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 60),
  kind text not null check (kind in ('table', 'kanban', 'deadline', 'calendar', 'gallery', 'overview')),
  position int not null default 0
);
create index views_app on views (app_id);

alter table views enable row level security;
alter table views force row level security;

create policy views_read on views for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy views_system on views for all
  using (trame_is_system()) with check (trame_is_system());
