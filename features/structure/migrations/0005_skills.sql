-- Skills, the tenth notion (spec 024, D-025): how to do one thing, written in Markdown. A space keeps
-- its skills; routines and agents point to them; every assistant reads them through MCP. They are
-- data, written through the single pipe like the rest of the structure.

create table skills (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  description text not null default '' check (length(description) <= 400),
  body text not null default '' check (length(body) <= 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index skills_space on skills (space_id);

alter table skills enable row level security;
alter table skills force row level security;

create policy skills_read on skills for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy skills_system on skills for all
  using (trame_is_system()) with check (trame_is_system());
