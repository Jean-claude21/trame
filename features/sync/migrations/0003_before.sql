-- Spec 130: what the person had written before an entry was joined, given back when it is taken apart.
alter table originals add column before jsonb;
