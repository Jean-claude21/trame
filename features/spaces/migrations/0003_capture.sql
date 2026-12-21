-- The collection quick captures land in (spec 021). The structure feature makes the collections
-- and ties this column to them.
alter table spaces add column capture_type_id uuid;
