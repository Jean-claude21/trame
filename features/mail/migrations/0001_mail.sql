-- Mail (spec 095): what Trame shows of the mailboxes a person connected. The words of a message stay in
-- its mailbox; only who, when, the subject and a summary are kept. It belongs to the person alone, even
-- in a shared space.
create table mail_items (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid not null references spaces (id) on delete cascade,
  tool_id uuid not null references tools (id) on delete cascade,
  message_id text not null check (length(message_id) <= 1000),
  sender text not null default '',
  sender_name text not null default '',
  subject text not null default '',
  sent_at timestamptz not null,
  url text,
  -- What waits for an answer, what is good to know, and the rest, never shown.
  kind text not null check (kind in ('reply', 'know', 'rest')),
  summary text not null default '',
  draft text not null default '',
  entry_id uuid,
  -- The entries it may speak of, when it could be several.
  maybe uuid[] not null default '{}',
  -- The change it brings to its entry, waiting for the person's word like any other.
  change_id uuid,
  -- What it changes in the entry, kept until the person says which one.
  brings jsonb,
  state text not null default 'open' check (state in ('open', 'done')),
  -- Since when it waits: put back in the list by the person, it is not closed by an answer sent before.
  opened_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (tool_id, message_id)
);
create index mail_items_open on mail_items (account_id, space_id, sent_at desc) where state = 'open';
create index mail_items_entry on mail_items (entry_id) where entry_id is not null;

create table mail_settings (
  account_id uuid primary key references accounts (id) on delete cascade,
  -- What matters to this person, in their words.
  rule text not null default '' check (length(rule) <= 2000),
  -- The mailbox a new message leaves from.
  box uuid references tools (id) on delete set null,
  sorted_at timestamptz
);

alter table mail_items enable row level security;
alter table mail_items force row level security;
create policy mail_items_own on mail_items for select
  using (trame_is_system() or account_id = trame_account_id());
create policy mail_items_system on mail_items for all
  using (trame_is_system()) with check (trame_is_system());
alter table mail_settings enable row level security;
alter table mail_settings force row level security;
create policy mail_settings_own on mail_settings for select
  using (trame_is_system() or account_id = trame_account_id());
create policy mail_settings_system on mail_settings for all
  using (trame_is_system()) with check (trame_is_system());
