-- Agents become keys, one kind of access beside the connected assistants (spec 039, D-041). Trame
-- wakes nobody any more, and « propose » gives way to one circuit: written, marked to check.
drop table agent_wakes;

alter table agents rename to access_keys;
alter index agents_space rename to access_keys_space;
alter policy agents_read on access_keys rename to access_keys_read;
alter policy agents_system on access_keys rename to access_keys_system;

alter table access_keys drop column wake_url;
alter table access_keys add column verify boolean not null default true;
update access_keys set verify = rights::text like '%"propose"%';
update access_keys set rights = replace(rights::text, '"propose"', '"edit"')::jsonb where verify;

-- No limit when empty; the day's calls are counted on the row itself.
alter table access_keys alter column daily_limit drop not null;
alter table access_keys add column used_on date, add column used int not null default 0;
update access_keys k set used_on = u.day, used = u.calls
  from agent_usage u where u.agent_id = k.id and u.day = current_date;
drop table agent_usage;
