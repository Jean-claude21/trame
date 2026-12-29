-- Who acted for the person is an access (spec 039, D-041). The history kept under the former name is
-- rewritten so that it reads, and undoes, as today.
alter table changes rename column agent to access;

-- The settings of a key as they are now: no wake address, « propose » turned into verify.
create function pg_temp.access_state(s jsonb) returns jsonb language sql as $$
  select (s - 'wakeUrl')
    || jsonb_build_object('rights', replace(coalesce(s->'rights', '{}')::text, '"propose"', '"edit"')::jsonb)
    || jsonb_build_object('verify', coalesce(s->'rights', '{}')::text like '%"propose"%')
$$;

update changes set
  ops = (
    select jsonb_agg(
      case o->>'op'
        when 'agent.create' then (o - 'agent')
          || jsonb_build_object('op', 'access.create', 'access', pg_temp.access_state(o->'agent'))
        when 'agent.update' then (o - 'agent') || jsonb_build_object(
          'op', 'access.update', 'access', o->'agent',
          'values', replace(((o->'values') - 'wakeUrl')::text, '"propose"', '"edit"')::jsonb)
        when 'agent.revoke' then (o - 'agent')
          || jsonb_build_object('op', 'access.revoke', 'access', o->'agent')
        else o end order by n)
    from jsonb_array_elements(ops) with ordinality x(o, n)),
  effects = coalesce((
    select jsonb_agg(
      case e->>'kind'
        when 'agent.created' then e || jsonb_build_object(
          'kind', 'access.created', 'after', pg_temp.access_state(e->'after'))
        when 'agent.updated' then e || jsonb_build_object(
          'kind', 'access.updated', 'before', pg_temp.access_state(e->'before'),
          'after', pg_temp.access_state(e->'after'))
        else e end order by n)
    from jsonb_array_elements(effects) with ordinality x(e, n)), '[]')
where ops::text like '%"agent.%';
