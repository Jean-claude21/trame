-- The person chooses their calendars one by one (spec 076). Null: the main one only, as before.
alter table calendar_links add column calendars text[];
-- Whether the person let Trame read the list of their calendars.
alter table calendar_links add column lists boolean not null default false;
