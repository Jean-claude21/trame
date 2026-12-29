-- Templates (spec 037, D-039): the values an entry may start from, a setting of its collection.
alter table types add column templates jsonb not null default '[]';
