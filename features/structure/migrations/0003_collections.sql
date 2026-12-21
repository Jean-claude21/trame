-- Everything is a collection (spec 021, D-022). A view belongs to an app or to a collection on its
-- own; each space names the collection quick captures land in, and gets a « Notes » collection,
-- ordinary data the person can rename and reshape.

alter table views alter column app_id drop not null;
alter table views add column type_id uuid references types (id) on delete cascade;
alter table views add constraint views_one_scope check (not (app_id is not null and type_id is not null));
create index views_type on views (type_id);

alter table spaces add constraint spaces_capture_type_fkey
  foreign key (capture_type_id) references types (id) on delete set null;

-- The starting collection of a space, in its creator's language.
create function trame_seed_space() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  locale text;
  notes uuid;
begin
  select a.locale into locale from accounts a where a.id = new.created_by;
  insert into types (space_id, name, fields)
  values (
    new.id,
    'Notes',
    jsonb_build_array(
      jsonb_build_object('key', 'title', 'label', case when locale = 'en' then 'Title' else 'Titre' end,
        'kind', 'text', 'long', false, 'unique', false, 'required', false),
      jsonb_build_object('key', 'text', 'label', case when locale = 'en' then 'Text' else 'Texte' end,
        'kind', 'text', 'long', true, 'unique', false, 'required', true)
    )
  )
  returning id into notes;
  update spaces set capture_type_id = notes where id = new.id;
  return new;
end $$;

create trigger spaces_seed after insert on spaces for each row execute function trame_seed_space();

-- Spaces that exist already get the same starting collection.
do $$
declare
  s record;
  notes uuid;
begin
  for s in select sp.id, a.locale from spaces sp join accounts a on a.id = sp.created_by loop
    insert into types (space_id, name, fields)
    values (
      s.id,
      'Notes',
      jsonb_build_array(
        jsonb_build_object('key', 'title', 'label', case when s.locale = 'en' then 'Title' else 'Titre' end,
          'kind', 'text', 'long', false, 'unique', false, 'required', false),
        jsonb_build_object('key', 'text', 'label', case when s.locale = 'en' then 'Text' else 'Texte' end,
          'kind', 'text', 'long', true, 'unique', false, 'required', true)
      )
    )
    returning id into notes;
    update spaces set capture_type_id = notes where id = s.id;
  end loop;
end $$;
