-- What Trame wrote while the person was away (spec 052): told on return, until it is opened.
alter table talks add column unread boolean not null default false;
