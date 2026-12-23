-- A routine may ask Trame's own AI to work (spec 049): it runs outside the transaction that woke it, so
-- the routine says it is running meanwhile.
alter table routines drop constraint routines_action_kind;
alter table routines add constraint routines_action_kind
  check (action->>'kind' in ('remind', 'skill', 'create', 'ask'));
alter table routines drop constraint if exists routines_last_state_check;
alter table routines add constraint routines_last_state_check
  check (last_state in ('sent', 'nothing', 'failed', 'running'));
