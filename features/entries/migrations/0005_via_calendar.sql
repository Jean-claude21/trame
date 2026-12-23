-- What the person's calendar brings into a collection says so in the history (spec 050).
alter table changes drop constraint changes_via_check;
alter table changes add constraint changes_via_check
  check (via in ('console', 'chat', 'messenger', 'api', 'routine', 'calendar'));
