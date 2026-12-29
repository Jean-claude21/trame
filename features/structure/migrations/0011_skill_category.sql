-- A skill may stand under a word of the person's own (spec 080). Empty: under none.
alter table skills add column category text not null default '' check (length(category) <= 40);
