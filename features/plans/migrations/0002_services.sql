-- The credit of Trame's own services (spec 093), in millionths of a euro.
alter table plans add column extra_micro bigint not null default 0 check (extra_micro >= 0);

-- One line for each call that costs: kept before it leaves, settled once done.
create table service_uses (
  -- The number of the call: it is counted once.
  call uuid primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  -- The routine it worked for, and its words then. Both stay when the routine goes.
  routine_id uuid,
  routine_name text,
  service text not null,
  state text not null default 'held' check (state in ('held', 'done', 'failed')),
  -- What the person's credit gives for it, and how much of it comes from what they bought.
  price bigint not null check (price >= 0),
  bought bigint not null default 0 check (bought >= 0 and bought <= price),
  -- Its price is known before; otherwise its end tells, and `price` is the most it may be.
  known boolean not null,
  -- What it really cost Trame.
  cost bigint not null default 0,
  created_at timestamptz not null default now()
);
create index service_uses_account on service_uses (account_id, created_at);
create index service_uses_month on service_uses (created_at);
alter table service_uses enable row level security;
alter table service_uses force row level security;
create policy service_uses_read on service_uses for select
  using (trame_is_system() or account_id = trame_account_id());
create policy service_uses_write on service_uses for all
  using (trame_is_system()) with check (trame_is_system());
