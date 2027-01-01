-- The picture a topic wears (spec 120), by its name; none: its first letter.
alter table apps add column icon text check (length(icon) between 1 and 30);
