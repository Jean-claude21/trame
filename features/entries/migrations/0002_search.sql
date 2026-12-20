-- Search (spec 010): text folded the same way as `fold` in features/entries/domain.ts:
-- lower case, accents removed, œ/æ spelled out, typographic apostrophes made plain.
create or replace function trame_fold(input text) returns text
language sql immutable parallel safe as $$
  select replace(replace(replace(replace(lower(translate(coalesce(input, ''),
    'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖØòóôõöøÙÚÛÜùúûüÝýÿ’‘',
    'AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOOooooooUUUUuuuuYyy''''')),
    'œ', 'oe'), 'æ', 'ae'), 'ß', 'ss'), chr(8239), ' ')
$$;
