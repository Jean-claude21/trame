-- The person was told that Trame reads by itself, and answered (spec 112). Null: still to be told.
alter table understanding_rights add column told_at timestamptz;
-- Who already used the switch of spec 101 knows.
select set_config('trame.scope', 'system', true);
update understanding_rights set told_at = now();
