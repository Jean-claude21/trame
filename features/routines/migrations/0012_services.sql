-- A routine may have a service bring rows, or do one action of it (spec 092).
alter table routines drop constraint routines_action_kind;
alter table routines add constraint routines_action_kind check (
  action->>'kind' in ('remind', 'skill', 'create', 'ask', 'tidy', 'copy', 'morning', 'ideas', 'bring', 'act'));
