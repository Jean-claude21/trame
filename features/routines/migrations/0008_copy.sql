-- The tidy copy of a space in the person's Drive, brought up to date each day (spec 063).
alter table routines drop constraint routines_action_kind;
alter table routines add constraint routines_action_kind
  check (action->>'kind' in ('remind', 'skill', 'create', 'ask', 'tidy', 'copy'));
-- One for each person: each has their own Drive.
create unique index routines_one_copy on routines (space_id, account_id)
  where action->>'kind' = 'copy';
