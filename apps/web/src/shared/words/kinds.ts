import type { IconName } from '@trame/design';
import type { ViewKind } from '@/shared/data/api.ts';
import * as m from '@/paraglide/messages.js';

/** The sign and the name of each layout of a view. */
export const KIND_ICON: Record<ViewKind, IconName> = {
  table: 'i-table',
  kanban: 'i-kanban',
  calendar: 'i-cal',
  timeline: 'i-timeline',
  tree: 'i-merge',
  tracker: 'i-check',
  feed: 'i-list',
  gallery: 'i-gallery',
  chart: 'i-chart',
  overview: 'i-group',
};
export const KIND_NAME: Record<ViewKind, () => string> = {
  table: m.view_table,
  kanban: m.view_kanban,
  calendar: m.view_calendar,
  timeline: m.view_timeline,
  tree: m.view_tree,
  tracker: m.view_tracker,
  feed: m.view_feed,
  gallery: m.view_gallery,
  chart: m.view_chart,
  overview: m.view_overview,
};
