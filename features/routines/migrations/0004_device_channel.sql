-- A reminder may reach the person's devices (spec 038, D-040).
alter table routines drop constraint routines_channel_check;
alter table routines add constraint routines_channel_check
  check (channel in ('email', 'chat', 'messenger', 'space', 'device'));
-- The chat reaches nobody by itself: it only holds what an assistant must follow. The reminders that
-- waited there go by e-mail, at the hour they say.
update routines set channel = 'email' where channel = 'chat' and action->>'kind' = 'remind';
