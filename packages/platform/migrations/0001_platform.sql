-- Platform foundations (spec 002, D-004).
-- Scope: every request runs inside withAccount (one account) or withSystem (Trame itself).
-- Row level security is enabled and forced on every table, so the table owner obeys it too.

create or replace function trame_account_id() returns uuid
  language sql stable
  as $$ select nullif(current_setting('trame.account_id', true), '')::uuid $$;

create or replace function trame_is_system() returns boolean
  language sql stable
  as $$ select coalesce(current_setting('trame.scope', true), '') = 'system' $$;

-- The journal: what happened, by whom, append-only (never updated, never deleted).
create table journal (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  account_id uuid,
  actor text not null,
  kind text not null,
  subject text,
  data jsonb not null default '{}'::jsonb
);
create index journal_account_at on journal (account_id, at desc);

create or replace function journal_refuse_change() returns trigger
  language plpgsql
  as $$ begin raise exception 'journal is append-only' using errcode = 'P0001'; end $$;

create trigger journal_append_only before update or delete on journal
  for each row execute function journal_refuse_change();
create trigger journal_no_truncate before truncate on journal
  for each statement execute function journal_refuse_change();

alter table journal enable row level security;
alter table journal force row level security;

create policy journal_read on journal for select
  using (trame_is_system() or account_id = trame_account_id());
create policy journal_write on journal for insert
  with check (trame_is_system() or account_id = trame_account_id());
