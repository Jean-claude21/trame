-- What calls cost when a plan already counts their minutes (spec 087): known, but not taken from the day's limit.
alter table assistant_days add column counted_cost bigint not null default 0;
