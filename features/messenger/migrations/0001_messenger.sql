-- Messenger (spec 015, D-015): one linked chat per account, the space where its messages arrive.
create table messenger_links (
  account_id uuid primary key references accounts (id) on delete cascade,
  chat_id text not null unique,
  space_id uuid references spaces (id) on delete set null,
  linked_at timestamptz not null default now()
);

-- One-time codes to link a chat: only their hash is kept, ten minutes, used once.
create table messenger_codes (
  code_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  expires_at timestamptz not null
);
create index messenger_codes_account on messenger_codes (account_id);

-- Updates already handled (Telegram retries until it gets a 200): the same message never counts twice.
create table messenger_seen (
  update_id bigint primary key,
  seen_at timestamptz not null default now()
);

alter table messenger_links enable row level security;
alter table messenger_links force row level security;
create policy messenger_links_own on messenger_links
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());

alter table messenger_codes enable row level security;
alter table messenger_codes force row level security;
create policy messenger_codes_own on messenger_codes
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());

alter table messenger_seen enable row level security;
alter table messenger_seen force row level security;
create policy messenger_seen_system on messenger_seen
  using (trame_is_system()) with check (trame_is_system());
