-- The most one work may cost (spec 105), in millionths of a euro; a yes gives it as much again.
alter table works add column most_micro bigint not null default 250000;
