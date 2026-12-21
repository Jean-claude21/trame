-- Every entry belongs to a collection (spec 021, D-022): the notes of a space move into its
-- « Notes » collection, and the history is rewritten in the common form, still undoable.

update entries e set type_id = s.capture_type_id
from spaces s where e.space_id = s.id and e.type_id is null;

alter table entries drop constraint entries_type_id_fkey;
alter table entries alter column type_id set not null;
-- A collection is only removed by undoing its creation, refused while it holds live entries:
-- the entries already deleted go with it (their content stays in the history).
alter table entries add constraint entries_type_id_fkey
  foreign key (type_id) references types (id) on delete cascade;

-- Operations: a note created without a collection names the « Notes » collection; filing a note
-- is moving an entry.
update changes c set ops = (
  select jsonb_agg(
    case
      when o ->> 'op' = 'entry.create' and (o -> 'type' is null or o -> 'type' = 'null'::jsonb)
        and o -> 'typeOp' is null
        then jsonb_set(o, '{type}', to_jsonb(s.capture_type_id::text))
      when o ->> 'op' = 'note.file'
        then (o - 'note' - 'op') || jsonb_build_object('op', 'entry.move', 'entry', o -> 'note')
      else o
    end order by i)
  from jsonb_array_elements(c.ops) with ordinality as x(o, i)
)
from spaces s
where c.space_id = s.id and jsonb_typeof(c.ops) = 'array' and jsonb_array_length(c.ops) > 0;

-- Effects: a filed note is an entry moved from « Notes » to its collection.
update changes c set effects = (
  select jsonb_agg(
    case
      when f ->> 'kind' = 'note.filed'
        then (f - 'kind' - 'type') || jsonb_build_object(
          'kind', 'entry.moved', 'from', s.capture_type_id::text, 'to', f -> 'type')
      else f
    end order by i)
  from jsonb_array_elements(c.effects) with ordinality as x(f, i)
)
from spaces s
where c.space_id = s.id and jsonb_typeof(c.effects) = 'array' and jsonb_array_length(c.effects) > 0
  and c.effects @> '[{"kind": "note.filed"}]';
