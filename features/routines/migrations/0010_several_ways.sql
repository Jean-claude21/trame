-- A routine may speak by several ways at once (spec 079). `channel` keeps the first, so a version before
-- this one still reads every routine; `channels` holds them all when there are two or more.
alter table routines add column channels text[]
  check (cardinality(channels) >= 2 and channels <@ array['email', 'device', 'messenger']);
