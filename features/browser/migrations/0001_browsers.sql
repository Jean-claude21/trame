-- The browser Trame holds for a person (spec 109): which machine, who has the hand, until when it is paid.
create table browsers (
  account_id uuid primary key references accounts (id) on delete cascade,
  machine text not null,
  -- What opens the machine, sealed: never given to anyone.
  sealed text not null,
  who text not null default 'trame' check (who in ('trame', 'person')),
  -- The conversation or the work that holds it, and until when.
  held_by text,
  held_until timestamptz,
  -- Its time awake is counted up to there.
  counted_to timestamptz not null default now(),
  used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Where the person signed in, in that browser: an address and dates, never what they typed.
create table browser_sites (
  account_id uuid not null references accounts (id) on delete cascade,
  host text not null check (length(host) between 1 and 253),
  signed_at timestamptz not null default now(),
  used_at timestamptz not null default now(),
  paused boolean not null default false,
  -- Opened only when the person asks: never by a routine or a work on its own.
  asked boolean not null default false,
  primary key (account_id, host)
);

alter table browsers enable row level security;
alter table browsers force row level security;
create policy browsers_own on browsers using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
alter table browser_sites enable row level security;
alter table browser_sites force row level security;
create policy browser_sites_own on browser_sites
  using (trame_is_system() or account_id = trame_account_id())
  with check (trame_is_system() or account_id = trame_account_id());
