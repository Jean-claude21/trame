-- A wake may carry the skill that says how to do the task (spec 024): the agent reads it with the
-- words, so every agent follows the same written method.
alter table agent_wakes add column skill_id uuid references skills (id) on delete set null;
