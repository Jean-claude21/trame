-- What a layout needs beyond filters and tables: a chart's settings, a dashboard's blocks (spec 042).
-- The next layouts of the plan (D-042) are allowed here once: the code says which exist.
alter table views add column layout jsonb not null default '{}'::jsonb;
alter table views drop constraint views_kind_check;
alter table views add constraint views_kind_check
  check (kind in ('table', 'kanban', 'calendar', 'gallery', 'overview',
                  'chart', 'tracker', 'feed', 'timeline', 'tree'));
