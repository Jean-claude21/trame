-- Spec 015: a routine may also go to the person's linked phone (Telegram).
alter table routines drop constraint routines_channel_check;
alter table routines add constraint routines_channel_check
  check (channel in ('email', 'chat', 'messenger'));
