import { z } from 'zod';
import { TableSettings, VIEW_KINDS, ViewLayout } from '@trame/contracts';
import { Label } from './domain.ts';

/** How a calendar view opens (spec 034); without one, each person's last choice. */
export const CALENDAR_MODES = ['day', 'week', 'month', 'list'] as const;
export type CalendarMode = (typeof CALENDAR_MODES)[number];

/** When a view's dated entries fall, against today. */
export const VIEW_WHEN = ['past', 'today', 'week', 'future'] as const;

/**
 * What a view keeps, read by field kind so it holds across collections: some collections only;
 * entries with a box left unticked; entries dated in a window (any date field counts).
 */
export const ViewFilter = z.object({
  types: z.array(z.uuid()).max(200).optional(),
  open: z.boolean().optional(),
  /** Keeps entries with a value read or deduced that no person confirmed yet (spec 026). */
  unsure: z.boolean().optional(),
  when: z.enum(VIEW_WHEN).optional(),
});
export type ViewFilter = z.infer<typeof ViewFilter>;

/**
 * How a view reads each of its collections (spec 033), by collection: conditions, order, groups,
 * summaries, columns, stages. The conditions hold in every layout; the rest is for tables, the stage
 * for columns and the overview.
 */
export const ViewTables = z.record(z.uuid(), TableSettings);
export type ViewTables = z.infer<typeof ViewTables>;

/**
 * A view shows an app's collections, one collection on its own (`typeId`), or the whole space
 * (neither). It may keep a filter and be pinned to the home page.
 */
export const ViewInput = z.object({
  appId: z.uuid().nullable().default(null),
  typeId: z.uuid().nullable().default(null),
  name: Label,
  kind: z.enum(VIEW_KINDS),
  filter: ViewFilter.default({}),
  tables: ViewTables.default({}),
  mode: z.enum(CALENDAR_MODES).nullable().default(null),
  /** What its layout needs besides: a chart, the blocks of a dashboard (spec 042). */
  layout: ViewLayout.default({}),
  pinned: z.boolean().default(false),
});
export type ViewInput = z.input<typeof ViewInput>;

/** A view's change: what it leaves out stays as it is (no default fills it in). */
export const ViewPatch = z.object({
  name: Label.optional(),
  kind: z.enum(VIEW_KINDS).optional(),
  filter: ViewFilter.optional(),
  /** Collections named here take these settings; the others keep theirs. */
  tables: ViewTables.optional(),
  mode: z.enum(CALENDAR_MODES).nullable().optional(),
  layout: ViewLayout.optional(),
  pinned: z.boolean().optional(),
});
