-- How long a person's calls lasted, by day (spec 061): the month is what they read and what a plan caps.
alter table assistant_days add column call_seconds integer not null default 0;
