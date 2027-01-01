-- What woke a work (spec 104): what its steps read as {0}, and the routines it comes through.
alter table works add column about jsonb;
alter table works add column chain uuid[] not null default '{}';
-- The person agreed to something in it, and it went to its end.
alter table works add column agreed boolean not null default false;
create index works_origin on works (origin_id, created_at desc) where origin = 'routine';
