-- The face a person speaks to (spec 061): theirs on every device.
alter table accounts add column mascot text not null default 'weaver'
  check (mascot in ('weaver', 'ball', 'cat'));
