import { z } from 'zod';
import { doneOf, isDone, type TableEntry, type TableField } from './table.ts';
import { valueOf } from './table-rows.ts';

/**
 * A tracker (spec 043): rows to do again, a column per day. Each tick is an entry of a log: a
 * collection whose entries say which row and which day. Nothing here knows what is tracked.
 */
const Key = z.string().min(1).max(60);
export const TrackSettings = z.object({
  /** The log: the collection that gains an entry at each tick. */
  type: z.uuid(),
  /** Its field that says which row: a link, a choice or a person. */
  row: Key,
  /** Its field that says which day. */
  date: Key,
  /** Its number shown in the box. */
  amount: Key.optional(),
  /** How many days a week, read from this number of the row's own entry. */
  perWeek: Key.optional(),
});
export type TrackSettings = z.infer<typeof TrackSettings>;

/** The fields of a log that may name the row. */
export const trackRows = (log: TableField[]) =>
  log.filter((f) => ['link', 'choice', 'person'].includes(f.kind) && !f.multiple);
export const trackDates = (log: TableField[]) => log.filter((f) => f.kind === 'date');
export const trackAmounts = (log: TableField[]) => log.filter((f) => f.kind === 'number');
export const trackGoals = (row: TableField[]) => row.filter((f) => f.kind === 'number');

export type TrackProblem = {
  code: 'unknown_field' | 'track_row' | 'track_date' | 'track_amount' | 'track_rhythm';
  field: string;
};

/** What a tracker asks that these fields cannot give, or null. `rows` are the row's own fields. */
export function trackProblem(
  t: TrackSettings,
  log: TableField[],
  rows: TableField[] | undefined,
): TrackProblem | null {
  const check = (
    key: string | undefined,
    from: TableField[],
    allowed: TableField[],
    code: TrackProblem['code'],
  ): TrackProblem | null => {
    if (key === undefined) return null;
    if (!from.some((f) => f.key === key)) return { code: 'unknown_field', field: key };
    return allowed.some((f) => f.key === key) ? null : { code, field: key };
  };
  return (
    check(t.row, log, trackRows(log), 'track_row') ??
    check(t.date, log, trackDates(log), 'track_date') ??
    check(t.amount, log, trackAmounts(log), 'track_amount') ??
    check(t.perWeek, rows ?? [], trackGoals(rows ?? []), 'track_rhythm')
  );
}

/** One row on one day. */
export interface Mark {
  /** Entries that count. */
  done: string[];
  /** Entries there but not done yet: planned, or left open. */
  open: string[];
  amount: number | null;
}

/** What says a log's entry is done, when its fields do: never the field that names the row. */
export const trackDone = (t: TrackSettings, log: TableField[]) =>
  doneOf(log.filter((f) => f.key !== t.row));

/** Every mark of some days, by row then by day. */
export function marksOf(
  t: TrackSettings,
  log: TableField[],
  entries: TableEntry[],
  days: string[],
): Map<string, Map<string, Mark>> {
  const date = log.find((f) => f.key === t.date);
  const done = trackDone(t, log);
  const shown = new Set(days);
  const out = new Map<string, Map<string, Mark>>();
  for (const e of entries) {
    const row = e.values[t.row];
    const at = date && valueOf(date, e.values[t.date]);
    if (typeof row !== 'string' || at?.t !== 'date') continue;
    const day = at.v.slice(0, 10);
    if (!shown.has(day)) continue;
    const line = out.get(row) ?? new Map<string, Mark>();
    out.set(row, line);
    const mark = line.get(day) ?? { done: [], open: [], amount: null };
    line.set(day, mark);
    if (done && !isDone(done, e.values)) {
      mark.open.push(e.id);
      continue;
    }
    mark.done.push(e.id);
    const n = t.amount ? e.values[t.amount] : undefined;
    // Decimals added as people read them: 0.1 and 0.2 make 0.3.
    if (typeof n === 'number') mark.amount = Number(((mark.amount ?? 0) + n).toPrecision(12));
  }
  return out;
}

/** What a tick writes: the row, the day, done, and the number when one is given. */
export function tickValues(
  t: TrackSettings,
  log: TableField[],
  row: { value: string; title: string },
  day: string,
  amount?: number,
): Record<string, string | number | boolean> {
  const done = trackDone(t, log);
  return {
    title: row.title,
    [t.row]: row.value,
    [t.date]: day,
    ...(done ? { [done.key]: done.kind === 'checkbox' ? true : done.options!.at(-1)! } : {}),
    ...(t.amount && amount !== undefined ? { [t.amount]: amount } : {}),
  };
}

/**
 * Whether an entry of the log says no more than its tick did: taking the tick back may then remove it.
 * `defaults` are the values its collection gives by itself.
 */
export function isBareTick(
  t: TrackSettings,
  log: TableField[],
  values: Record<string, unknown>,
  title: string,
  defaults: Record<string, unknown> = {},
): boolean {
  const own = new Set([t.row, t.date, t.amount, trackDone(t, log)?.key]);
  return log.every((f) => {
    const v = values[f.key];
    if (own.has(f.key) || ['rollup', 'formula'].includes(f.kind)) return true;
    if (v === undefined || v === null || v === '' || v === false) return true;
    if (Array.isArray(v) && !v.length) return true;
    return f.key === 'title' ? v === title : JSON.stringify(v) === JSON.stringify(defaults[f.key]);
  });
}
