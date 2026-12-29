-- One message in the morning for the whole day of a person, across their spaces (spec 075).
alter table routines drop constraint routines_action_kind;
alter table routines add constraint routines_action_kind
  check (action->>'kind' in ('remind', 'skill', 'create', 'ask', 'tidy', 'copy', 'morning'));
create unique index routines_one_morning on routines (account_id) where action->>'kind' = 'morning';
