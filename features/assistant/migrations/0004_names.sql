-- Conversations one finds again (spec 073): who gave the name, and whether it was a call. A call is
-- named from what was said once it is over; a name the person chose is never replaced.
alter table talks add column named text not null default 'words'
  check (named in ('none', 'words', 'trame', 'person'));
alter table talks add column call_seconds integer not null default 0;

-- The calls made before all carry the same name: they wait for theirs.
with calls as (
  select m.talk_id, greatest(1, extract(epoch from max(m.created_at) - min(m.created_at))::int) as s,
    (array_agg(m.spoken order by m.id))[1] as born
  from talk_messages m
  where m.talk_id in (select talk_id from talk_messages where spoken)
  group by m.talk_id
)
update talks t set call_seconds = least(c.s, 7200),
  named = case when c.born then 'none' else t.named end,
  title = case when c.born then '' else t.title end
from calls c where c.talk_id = t.id;
