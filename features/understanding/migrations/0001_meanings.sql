-- What each collection means to a person (spec 101): one sentence and its roles, beside the single pipe
-- because it is theirs alone and changes nothing of the space.
create table understanding_rights (
  account_id uuid primary key references accounts (id) on delete cascade,
  -- Trame reads by itself, to understand; asked directly, it always answers.
  alone boolean not null default true
);
alter table understanding_rights enable row level security;
alter table understanding_rights force row level security;
create policy understanding_rights_own on understanding_rights for all
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());

create table meanings (
  account_id uuid not null references accounts (id) on delete cascade,
  type_id uuid not null references types (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  phrase text not null default '' check (length(phrase) <= 200),
  roles text[] not null default '{}'
    check (roles <@ array['aimed', 'done', 'dated', 'measured', 'kept', 'person']),
  -- The keys of the fields it rests on.
  proof text[] not null default '{}',
  -- `private` waits for the person's yes; `left_out` is never read.
  state text not null default 'guessed'
    check (state in ('guessed', 'confirmed', 'corrected', 'private', 'left_out')),
  -- They agreed to have this private matter read.
  agreed boolean not null default false,
  -- The shape that was read, and how many entries there were then.
  shape text,
  step integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (account_id, type_id)
);
create index meanings_space on meanings (account_id, space_id);
alter table meanings enable row level security;
alter table meanings force row level security;
create policy meanings_own on meanings for all
  using (trame_is_system() or (account_id = trame_account_id() and trame_member_role(space_id) is not null))
  with check (trame_is_system() or (account_id = trame_account_id() and trame_member_role(space_id) is not null));
