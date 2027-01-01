-- How a person wants a kind of work done (spec 108): short rules learnt from their corrections, each on
-- a skill: one of the space by its id, or one of Trame's own by its key.
create table skill_rules (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  skill text not null check (length(skill) between 1 and 60),
  text text not null check (length(text) between 1 and 240),
  -- As it read before its last change, to go back.
  was text,
  -- The one case it is for; empty: always.
  about text not null default '' check (length(about) <= 80),
  -- Given to the whole space, by someone who may shape it.
  shared boolean not null default false,
  active boolean not null default true,
  -- Said again although it was kept: each one is a failure of Trame.
  again int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index skill_rules_skill on skill_rules (space_id, skill);

-- One time a skill was followed: what was asked and given, whether it was right, what it took.
create table skill_uses (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references spaces (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  skill text not null,
  asked text not null,
  gave text not null,
  state text not null default 'given' check (state in ('given', 'accepted', 'corrected')),
  -- What the check still found wrong when it was shown.
  faults jsonb not null default '[]',
  -- In millionths of the credit's own money.
  cost bigint not null default 0,
  ms int not null default 0,
  created_at timestamptz not null default now()
);
create index skill_uses_skill on skill_uses (account_id, space_id, skill, created_at desc);

-- What was corrected by hand and already brought up: once is enough.
create table skill_noticed (
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  mark text not null,
  primary key (account_id, space_id, mark)
);

alter table skill_rules enable row level security;
alter table skill_rules force row level security;
alter table skill_uses enable row level security;
alter table skill_uses force row level security;
alter table skill_noticed enable row level security;
alter table skill_noticed force row level security;

create policy skill_rules_read on skill_rules for select
  using (trame_is_system() or (trame_member_role(space_id) is not null
    and (shared or account_id = trame_account_id())));
create policy skill_rules_own on skill_rules for all
  using (trame_is_system() or (account_id = trame_account_id() and trame_member_role(space_id) is not null))
  with check (trame_is_system() or (account_id = trame_account_id() and trame_member_role(space_id) is not null));
create policy skill_uses_own on skill_uses for all
  using (trame_is_system() or (account_id = trame_account_id() and trame_member_role(space_id) is not null))
  with check (trame_is_system() or (account_id = trame_account_id() and trame_member_role(space_id) is not null));
create policy skill_noticed_own on skill_noticed for all
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
