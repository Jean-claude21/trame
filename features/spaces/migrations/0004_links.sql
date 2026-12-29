-- The links copied by hand beside the one sent by e-mail (spec 077): each opens the same invitation.
alter table invitations add column link_hashes text[] not null default '{}';
