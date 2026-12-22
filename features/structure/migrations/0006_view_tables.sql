-- How a view reads each of its collections (spec 033, D-035): conditions, order, groups, summaries
-- and columns, by collection. The « totals » rule of a collection goes away: a column's summary
-- says it, in a view, so whoever had totals keeps them.

alter table views
  add column tables jsonb not null default '{}'::jsonb check (jsonb_typeof(tables) = 'object');

do $$
declare
  t record;
  chosen uuid;
begin
  for t in
    select ty.id, ty.space_id, ty.app_id, a.locale,
      (select jsonb_object_agg(f ->> 'key', 'sum')
         from jsonb_array_elements(ty.fields) f where f ->> 'kind' = 'money') as summary
    from types ty
    join spaces s on s.id = ty.space_id
    left join accounts a on a.id = s.created_by
    where ty.rules ->> 'sum' = 'true'
    order by ty.created_at, ty.id
  loop
    continue when t.summary is null;
    -- The first table of its app, or of the collection when it is on its own.
    select v.id into chosen from views v
      where v.space_id = t.space_id and v.kind = 'table'
        and v.app_id is not distinct from t.app_id
        and v.type_id is not distinct from (case when t.app_id is null then t.id end)
      order by v.position, v.created_at, v.id limit 1;
    if chosen is null then
      insert into views (space_id, app_id, type_id, name, kind, position)
        values (t.space_id, t.app_id, case when t.app_id is null then t.id end,
          case when t.locale = 'en' then 'Table' else 'Tableau' end, 'table', -1)
        returning id into chosen;
    end if;
    update views set tables = tables || jsonb_build_object(t.id, jsonb_build_object('summary', t.summary))
      where id = chosen;
  end loop;
end $$;

update types set rules = rules - 'sum' where rules ? 'sum';
