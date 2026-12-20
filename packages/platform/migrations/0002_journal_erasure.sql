-- Spec 011: the journal stays append-only, with one exception the privacy page promises: when an
-- account is deleted, its own lines go with it. Only in the system scope, and only for the
-- account named by `trame.erasing` in the same transaction.
create or replace function journal_refuse_change() returns trigger
  language plpgsql
  as $$
begin
  if tg_op = 'DELETE' then
    if trame_is_system() and old.account_id is not null
       and old.account_id::text = current_setting('trame.erasing', true) then
      return old;
    end if;
  end if;
  raise exception 'journal is append-only' using errcode = 'P0001';
end $$;

create policy journal_erase on journal for delete using (trame_is_system());
