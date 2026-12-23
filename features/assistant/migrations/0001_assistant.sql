-- Trame's own AI (spec 049): the person's conversations and what they cost each day. A conversation is
-- the person's alone, even in a shared space; what it wrote there is in the space's history.
create table talks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  title text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index talks_account on talks (account_id, space_id, updated_at desc);

create table talk_messages (
  id bigint generated always as identity primary key,
  talk_id uuid not null references talks (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  who text not null check (who in ('person', 'trame')),
  text text not null default '',
  -- What was shown and done beside the words: visuals, Changes, calls that wait.
  shown jsonb not null default '[]',
  spoken boolean not null default false,
  created_at timestamptz not null default now()
);
create index talk_messages_talk on talk_messages (talk_id, id);

-- What the day cost, in millionths of a dollar: the limit is read here before each turn.
create table assistant_days (
  account_id uuid not null references accounts (id) on delete cascade,
  day date not null,
  cost bigint not null default 0,
  spoken_seconds integer not null default 0,
  primary key (account_id, day)
);

alter table talks enable row level security;
alter table talks force row level security;
create policy talks_own on talks for select
  using (trame_is_system() or account_id = trame_account_id());
create policy talks_system on talks for all
  using (trame_is_system()) with check (trame_is_system());

alter table talk_messages enable row level security;
alter table talk_messages force row level security;
create policy talk_messages_own on talk_messages for select
  using (trame_is_system() or account_id = trame_account_id());
create policy talk_messages_system on talk_messages for all
  using (trame_is_system()) with check (trame_is_system());

alter table assistant_days enable row level security;
alter table assistant_days force row level security;
create policy assistant_days_own on assistant_days for select
  using (trame_is_system() or account_id = trame_account_id());
create policy assistant_days_system on assistant_days for all
  using (trame_is_system()) with check (trame_is_system());
