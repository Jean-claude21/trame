-- Tools (spec 048): the outside services a person connects. They belong to the person alone: no one
-- else in a shared space sees or uses them. The key or the sign-in is sealed by the vault.
create table tools (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  kind text not null check (kind in ('mcp', 'api')),
  address text not null check (length(address) <= 500),
  auth text not null check (auth in ('none', 'key', 'oauth')),
  preset text,
  notes text not null default '',
  state text not null default 'sign_in' check (state in ('sign_in', 'connected', 'broken')),
  detail text,
  paused boolean not null default false,
  -- What it can do: name, words, shape, whether it only reads, and the person's right.
  actions jsonb not null default '[]',
  sealed text,
  created_at timestamptz not null default now(),
  checked_at timestamptz
);
create index tools_account on tools (account_id, created_at);

-- Every call that went out, or waits for the person's word. What came back is kept short.
create table tool_calls (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references tools (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  space_id uuid references spaces (id) on delete set null,
  action text not null,
  input jsonb not null default '{}',
  via text not null check (via in ('console', 'chat', 'voice', 'routine')),
  why text not null default '',
  state text not null check (state in ('waiting', 'running', 'done', 'failed', 'refused')),
  result text,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index tool_calls_account on tool_calls (account_id, created_at desc);
create index tool_calls_waiting on tool_calls (account_id) where state = 'waiting';

alter table tools enable row level security;
alter table tools force row level security;
create policy tools_own on tools for select
  using (trame_is_system() or account_id = trame_account_id());
create policy tools_system on tools for all
  using (trame_is_system()) with check (trame_is_system());

alter table tool_calls enable row level security;
alter table tool_calls force row level security;
create policy tool_calls_own on tool_calls for select
  using (trame_is_system() or account_id = trame_account_id());
create policy tool_calls_system on tool_calls for all
  using (trame_is_system()) with check (trame_is_system());
