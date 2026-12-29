-- What a web address shows before it is opened (spec 087), read once per space. The picture stays where
-- it is: only its address is kept.
create table link_previews (
  space_id uuid not null references spaces (id) on delete cascade,
  address_hash text not null,
  address text not null,
  title text not null default '',
  description text not null default '',
  site text not null default '',
  picture text,
  fetched_at timestamptz not null default now(),
  primary key (space_id, address_hash)
);
create index link_previews_day on link_previews (space_id, fetched_at);

alter table link_previews enable row level security;
alter table link_previews force row level security;
create policy link_previews_read on link_previews for select
  using (trame_is_system() or trame_member_role(space_id) is not null);
create policy link_previews_system on link_previews for all
  using (trame_is_system()) with check (trame_is_system());
