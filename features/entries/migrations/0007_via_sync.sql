-- What a followed tool brings into a list says so in the history (spec 110).
alter table changes drop constraint changes_via_check;
alter table changes add constraint changes_via_check
  check (via in ('console', 'chat', 'messenger', 'api', 'routine', 'calendar', 'sync'));
