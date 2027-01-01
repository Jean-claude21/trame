-- The step of a work a call was made for (spec 103): looked up after a stop, so nothing leaves twice.
alter table tool_calls add column unit_id uuid;
create index tool_calls_unit on tool_calls (unit_id) where unit_id is not null;
