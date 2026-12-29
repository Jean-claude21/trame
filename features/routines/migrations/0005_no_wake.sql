-- Trame wakes no agent any more (spec 039, D-041). A routine that did keeps its words and hour, paused:
-- with a skill, the person's assistant may follow it; without one, it is a reminder.
alter table routines drop constraint routines_action_kind;
update routines set
  action = case when action ? 'skill'
    then jsonb_build_object('kind', 'skill', 'skill', action->'skill', 'text', action->'text')
    else jsonb_build_object('kind', 'remind', 'text', action->'text') end,
  channel = case when action ? 'skill' then 'chat' else 'email' end,
  paused = true, next_run_at = null
where action->>'kind' = 'agent';
alter table routines add constraint routines_action_kind
  check (action->>'kind' in ('remind', 'skill', 'create'));
