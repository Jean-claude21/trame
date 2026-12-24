-- The notes that wait are filed by Trame's own AI, by itself, at the hour the person chose (spec 062).
alter table routines drop constraint routines_action_kind;
alter table routines add constraint routines_action_kind
  check (action->>'kind' in ('remind', 'skill', 'create', 'ask', 'tidy'));
-- One is enough for a space: two would file the same notes.
create unique index routines_one_tidy on routines (space_id) where action->>'kind' = 'tidy';
