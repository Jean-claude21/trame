-- Trame looks at what a person connected and proposes, at the hours they chose (spec 083): one each.
alter table routines drop constraint routines_action_kind;
alter table routines add constraint routines_action_kind
  check (action->>'kind' in ('remind', 'skill', 'create', 'ask', 'tidy', 'copy', 'morning', 'ideas'));
create unique index routines_one_ideas on routines (account_id) where action->>'kind' = 'ideas';
