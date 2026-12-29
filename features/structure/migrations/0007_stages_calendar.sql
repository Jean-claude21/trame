-- Stages on any single choice, one list of dates (spec 034, D-036). The « stages » rule goes away:
-- the field followed is a setting of each view. « By deadline » becomes a calendar that opens as a
-- list. Whoever had either keeps what they saw, under the same name.

alter table views
  add column mode text check (mode is null or mode in ('day', 'week', 'month', 'list'));

do $$
declare
  v record;
  t record;
  followed uuid[];
  others integer;
begin
  for v in select * from views where kind in ('kanban', 'overview') loop
    followed := '{}';
    others := 0;
    for t in
      select ty.id, ty.rules ->> 'stages' = 'true' as staged,
        (select f ->> 'key' from jsonb_array_elements(ty.fields) with ordinality x(f, n)
           where f ->> 'kind' = 'choice' and coalesce(f ->> 'multiple', 'false') <> 'true'
           order by n limit 1) as stage
      from types ty
      where ty.space_id = v.space_id
        and case when v.app_id is not null then ty.app_id = v.app_id
                 when v.type_id is not null then ty.id = v.type_id
                 else true end
      order by ty.created_at, ty.id
    loop
      continue when t.stage is null;
      if not coalesce(t.staged, false) then
        others := others + 1;
        continue;
      end if;
      followed := followed || t.id;
      update views set tables = tables || jsonb_build_object(t.id,
          coalesce(tables -> (t.id::text), '{}'::jsonb) || jsonb_build_object('stage', t.stage))
        where id = v.id;
    end loop;
    -- Columns showed only the collections with the rule: the view now says so itself.
    if v.kind = 'kanban' and others > 0 and cardinality(followed) > 0
       and coalesce(jsonb_array_length(v.filter -> 'types'), 0) = 0 then
      update views set filter = filter || jsonb_build_object('types', to_jsonb(followed))
        where id = v.id;
    end if;
  end loop;
end $$;

update views set kind = 'calendar', mode = 'list' where kind = 'deadline';
alter table views drop constraint views_kind_check;
alter table views add constraint views_kind_check
  check (kind in ('table', 'kanban', 'calendar', 'gallery', 'overview'));

alter table types drop column rules;
