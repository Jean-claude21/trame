-- When the person showed that the address is theirs (spec 066): a reset link opened from it, or the
-- outside account that vouches for it. A listed address gives the admin role only then.
select set_config('trame.scope', 'system', true);
alter table accounts add column email_proved_at timestamptz;
update accounts a set email_proved_at = i.created_at from identities i
  where i.account_id = a.id and lower(i.email) = lower(a.email);
update accounts a set email_proved_at = r.used_at from password_resets r
  where r.account_id = a.id and r.used_at is not null and a.email_proved_at is null;
update accounts set role = 'member' where email_proved_at is null;

create or replace function accounts_guard() returns trigger
  language plpgsql
  as $$
begin
  if not trame_is_system() and (
    new.id is distinct from old.id or new.created_at is distinct from old.created_at
    or new.email is distinct from old.email or new.password_hash is distinct from old.password_hash
    or new.role is distinct from old.role
    or new.email_proved_at is distinct from old.email_proved_at
  ) then
    raise exception 'only the name, language and terms of an account can change in an account scope'
      using errcode = '42501';
  end if;
  return new;
end $$;
