-- How names look (spec 136): the picture and the colour of a list or of an option, for the whole
-- space. The words Trame knows need no row; here are what the AI said, once, of the others, and what
-- a person chose (`own`), never written over. `key` is the folded name, or the id of a list.

create table looks (
  space_id uuid not null references spaces (id) on delete cascade,
  key text not null check (length(key) between 1 and 120),
  icons text[] not null default '{}' check (cardinality(icons) <= 3),
  hue integer check (hue between 0 and 359),
  own boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (space_id, key)
);

alter table looks enable row level security;
alter table looks force row level security;

create policy looks_read on looks for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy looks_write on looks for all
  using (trame_is_system() or trame_member_role(space_id) in ('edit', 'owner'))
  with check (trame_is_system() or trame_member_role(space_id) in ('edit', 'owner'));
