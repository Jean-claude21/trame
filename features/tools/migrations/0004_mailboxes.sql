-- A mailbox is a tool like the others (spec 095), reached by the two open standards of mail.
alter table tools drop constraint tools_kind_check;
alter table tools add constraint tools_kind_check check (kind in ('mcp', 'api', 'mail'));
