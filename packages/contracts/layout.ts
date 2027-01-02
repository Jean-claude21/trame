import { z } from 'zod';
import { Planned, ChartSettings } from './chart.ts';
import { TrackSettings } from './track.ts';
import { feedFields, Spans } from './flow.ts';
import { TreeSettings } from './tree.ts';
import { canCover, stageOf, type TableField } from './table.ts';

/** The layouts of a saved view, in the order they are offered. */
export const VIEW_KINDS = [
  'table',
  'kanban',
  'calendar',
  'timeline',
  'tree',
  'tracker',
  'feed',
  'gallery',
  'chart',
  'overview',
] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

/** How wide a block of a dashboard is: a third, a half, two thirds, or the whole width. */
export const BLOCK_SIZES = ['s', 'm', 'w', 'l'] as const;
export type BlockSize = (typeof BLOCK_SIZES)[number];
/** What a dashboard shows by itself: its figures, its stages, what comes next. */
export const OWN_BLOCKS = ['figures', 'stages', 'coming'] as const;
export type OwnBlock = (typeof OWN_BLOCKS)[number];
/** A list on a dashboard (spec 088): the latest entries of a collection, or those that come next. */
export const ListSettings = z.object({
  type: z.uuid(),
  order: z.enum(['latest', 'coming', 'notice']).default('latest'),
  /** For what comes next: the field that says every how many months it comes back (spec 138). */
  every: z.string().min(1).max(60).optional(),
  /** What comes back, with what it costs a month and a year above it (spec 139). */
  totals: z.literal(true).optional(),
  /** The date one wants it over: written a few days before the next time. */
  stop: z.string().min(1).max(60).optional(),
  /** For what is worth a look: the list that holds what comes back. */
  planned: Planned.optional(),
  /** Written here, with nothing like it in the tool that fills the list: what to ask, and to write. */
  alone: z
    .object({
      field: z.string().min(1).max(60),
      value: z.string().min(1).max(80),
      ask: z.string().min(1).max(120),
    })
    .optional(),
  /** What the person has already answered. */
  seen: z.array(z.string().max(200)).max(200).optional(),
  /** The fields shown beside the name. */
  columns: z.array(z.string().min(1).max(60)).max(12).optional(),
});
export type ListSettings = z.infer<typeof ListSettings>;
const cardName = z.string().trim().max(60).optional();
export const Block = z.union([
  z.object({ show: z.enum(OWN_BLOCKS), size: z.enum(BLOCK_SIZES).default('l') }),
  z.object({ view: z.uuid(), size: z.enum(BLOCK_SIZES).default('m') }),
  // A card with its own settings: nothing to save as a view first (spec 088).
  z.object({ chart: ChartSettings, name: cardName, size: z.enum(BLOCK_SIZES).default('m') }),
  z.object({ list: ListSettings, name: cardName, size: z.enum(BLOCK_SIZES).default('m') }),
]);
export type Block = z.infer<typeof Block>;
/** A dashboard nobody arranged: what the overview always showed. */
export const FIRST_BLOCKS: Block[] = OWN_BLOCKS.map((show) => ({ show, size: 'l' }));

/** The days every dated card of a dashboard covers (spec 088). */
export const PERIODS = ['30d', '3m', '12m', 'year'] as const;
export type Period = (typeof PERIODS)[number];

/** What a layout needs beyond filters and tables (spec 042), one key per layout that has settings. */
export const ViewLayout = z.object({
  chart: ChartSettings.optional(),
  /** What a tracker ticks (spec 043). */
  track: TrackSettings.optional(),
  /** The dates a timeline lays its entries by, per collection; found by Trame when left out (spec 044). */
  spans: Spans.optional(),
  /** The link that holds a tree (spec 045). */
  tree: TreeSettings.optional(),
  /** The blocks of a dashboard, in order. */
  blocks: z.array(Block).max(24).optional(),
  /** The days a dashboard opens on; everything when left out (spec 088). */
  period: z.enum(PERIODS).optional(),
});
export type ViewLayout = z.infer<typeof ViewLayout>;

/**
 * The layouts these collections make possible: a table, a tracker, a tree, a chart and an overview always (what
 * a tracker needs may be made for it); columns with
 * a single choice; a calendar or a timeline with a date; a feed with a long text; a gallery with files or
 * web addresses.
 */
export function viewKindsFor(types: { fields: TableField[] }[]): ViewKind[] {
  const has = (kind: string) => types.some((t) => t.fields.some((f) => f.kind === kind));
  return VIEW_KINDS.filter((k) => {
    if (k === 'kanban') return types.some((t) => stageOf(t.fields));
    if (k === 'calendar' || k === 'timeline') return has('date');
    if (k === 'feed') return types.some((t) => feedFields(t.fields).text);
    if (k === 'gallery') return types.some((t) => t.fields.some(canCover));
    return true;
  });
}
