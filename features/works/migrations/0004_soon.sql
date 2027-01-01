-- What a routine does alone outside waits a little first, so that it can be stopped (spec 115).
alter table works add column leaves_at timestamptz;
