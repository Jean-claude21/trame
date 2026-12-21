-- Views across collections (spec 023, D-024). A view shows an app, a collection on its own, or the
-- whole space (no app, no collection). It keeps a filter, read by field kind so it holds across
-- collections, and can be pinned to the home page.

alter table views add column filter jsonb not null default '{}'::jsonb;
alter table views add column pinned boolean not null default false;
