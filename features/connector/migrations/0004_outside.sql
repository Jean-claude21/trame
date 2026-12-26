-- An AI of the person may use the outside tools they connected (spec 081). One that was already limited
-- stays so until the person says otherwise.
alter table oauth_grants add column outside boolean not null default true;
update oauth_grants set outside = false where access = 'read' or rights::text ~ '"(none|read)"';
