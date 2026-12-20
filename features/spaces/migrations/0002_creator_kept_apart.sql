-- Spec 011: deleting an account never deletes a shared space it only created. The creator becomes
-- unknown; the space stays with its members. (A personal space is removed by the deletion itself.)
alter table spaces alter column created_by drop not null;
alter table spaces drop constraint spaces_created_by_fkey;
alter table spaces add constraint spaces_created_by_fkey
  foreign key (created_by) references accounts (id) on delete set null;
