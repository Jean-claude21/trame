-- A routine does one of three things (spec 024, D-025): remind in the person's words, follow a skill
-- of the space, or wake an agent. Any other action, fixed in code before, goes; none was in
-- production or staging when this ran.
delete from routines where action->>'kind' not in ('remind', 'skill', 'agent');
alter table routines add constraint routines_action_kind
  check (action->>'kind' in ('remind', 'skill', 'agent'));
