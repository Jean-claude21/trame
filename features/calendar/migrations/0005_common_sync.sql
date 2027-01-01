-- The calendar goes back on the common engine (spec 110): what was followed before still is.
-- The rows are protected: without this, nothing would be seen, and nothing said.
select set_config('trame.scope', 'system', true);
insert into follows (id, account_id, space_id, type_id, tool, place, place_name, way, sends, brings,
    fields, time_zone, cursor, last_at, problem, created_at)
  select s.id, s.account_id, s.space_id, s.type_id, 'calendar', 'primary', 'Agenda', 'follow', true,
    s.imports, jsonb_build_object('title', 'title', 'when', s.field), s.time_zone, s.cursor, s.last_at,
    s.problem, s.created_at
  from calendar_syncs s;
-- A stamp was `when|title`; the event's said its span, read again at the next run.
insert into originals (follow_id, entry_id, item, born, state, here, there, seen, version)
  select m.sync_id, m.entry_id, m.event_id, case when m.imported then 'there' else 'here' end,
    case when m.gone then 'gone' else 'live' end, v.agreed, v.agreed, v.agreed, 0
  from calendar_mirrors m
  cross join lateral (select jsonb_build_object(
    'when', nullif(split_part(m.entry_stamp, '|', 1), ''),
    'title', substr(m.entry_stamp, strpos(m.entry_stamp, '|') + 1)) as agreed) v;
drop table calendar_mirrors;
drop table calendar_syncs;
