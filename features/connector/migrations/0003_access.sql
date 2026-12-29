-- An assistant has the same settings as a key (spec 039, D-041): verify in place of « propose », and
-- a daily limit (none unless the person sets one).
alter table oauth_grants add column verify boolean not null default false;
update oauth_grants set verify = true where access = 'propose' or rights::text like '%"propose"%';
alter table oauth_grants drop constraint oauth_grants_access_check;
update oauth_grants set access = 'edit' where access = 'propose';
update oauth_grants set rights = replace(rights::text, '"propose"', '"edit"')::jsonb
  where rights::text like '%"propose"%';
alter table oauth_grants add constraint oauth_grants_access_check check (access in ('edit', 'read'));
alter table oauth_grants add column daily_limit int check (daily_limit > 0);
alter table oauth_grants add column used_on date, add column used int not null default 0;
