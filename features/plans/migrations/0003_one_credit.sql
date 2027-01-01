-- One credit for Trame's AI and its services (spec 105), in millionths of a euro.
alter table service_uses add column work_id uuid;
create index service_uses_work on service_uses (work_id) where work_id is not null;

-- What Trame's AI cost, one line a day for each thing it worked for.
create table ai_uses (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  day date not null default current_date,
  -- The routine or the work it was for; neither: the conversation.
  routine_id uuid,
  routine_name text,
  work_id uuid,
  price bigint not null default 0 check (price >= 0),
  -- How much of it came from what they bought.
  bought bigint not null default 0 check (bought >= 0 and bought <= price),
  unique nulls not distinct (account_id, day, routine_id, work_id)
);
create index ai_uses_work on ai_uses (work_id) where work_id is not null;
alter table ai_uses enable row level security;
alter table ai_uses force row level security;
create policy ai_uses_read on ai_uses for select
  using (trame_is_system() or account_id = trame_account_id());
create policy ai_uses_write on ai_uses for all
  using (trame_is_system()) with check (trame_is_system());
