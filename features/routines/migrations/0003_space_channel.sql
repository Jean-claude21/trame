-- A routine may write an entry (spec 037, D-039): what it does stays in the space, nothing is sent.
alter table routines drop constraint routines_channel_check;
alter table routines add constraint routines_channel_check
  check (channel in ('email', 'chat', 'messenger', 'space'));
alter table routines drop constraint routines_action_kind;
alter table routines add constraint routines_action_kind
  check (action->>'kind' in ('remind', 'skill', 'agent', 'create'));
