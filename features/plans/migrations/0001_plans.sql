-- Free and Plus (spec 064): the period paid, the minutes bought, and each purchase.
create table plans (
  account_id uuid primary key references accounts (id) on delete cascade,
  paid_until timestamptz,
  -- Seconds of calls bought and not used yet: they never expire.
  extra_seconds integer not null default 0 check (extra_seconds >= 0),
  -- The end already announced, then told: each is written once for one end.
  warned_for timestamptz,
  ended_for timestamptz
);
alter table plans enable row level security;
alter table plans force row level security;
create policy plans_read on plans for select
  using (trame_is_system() or account_id = trame_account_id());
create policy plans_write on plans for all
  using (trame_is_system()) with check (trame_is_system());

-- A purchase stays for the accounts of the business when the person leaves, without saying whose.
create table plan_orders (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts (id) on delete set null,
  offer text not null,
  created_at timestamptz not null default now(),
  -- The store's own number: a sale counts once.
  sale text unique,
  amount text,
  currency text,
  paid_at timestamptz
);
create index plan_orders_account on plan_orders (account_id);
alter table plan_orders enable row level security;
alter table plan_orders force row level security;
create policy plan_orders_read on plan_orders for select
  using (trame_is_system() or account_id = trame_account_id());
create policy plan_orders_write on plan_orders for all
  using (trame_is_system()) with check (trame_is_system());
