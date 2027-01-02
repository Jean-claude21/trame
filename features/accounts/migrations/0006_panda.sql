-- The panda is the face of Trame (spec 127). Who never chose had the weaver: they get the panda too.
alter table accounts drop constraint if exists accounts_mascot_check;
alter table accounts add constraint accounts_mascot_check check (mascot in ('panda', 'weaver', 'ball', 'cat'));
alter table accounts alter column mascot set default 'panda';
update accounts set mascot = 'panda' where mascot = 'weaver';
