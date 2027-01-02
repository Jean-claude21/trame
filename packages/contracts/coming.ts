import { addDays, addSteps, type ChartSettings, type Planned } from './chart.ts';
import { doneOf, isDone, type TableEntry, type TableField } from './table.ts';
import { stepStart } from './table-rows.ts';

/** What comes back, and what is left under a limit (spec 138): pure, and the same everywhere. */

/** The same day some months later; the last day of a shorter month stands for the 31st. */
const monthsAfter = (day: string, n: number): string => {
  const first = addSteps(`${day.slice(0, 7)}-01`, 'month', n);
  const last = addDays(addSteps(first, 'month', 1), -1);
  const same = `${first.slice(0, 7)}-${day.slice(8, 10)}`;
  return same < last ? same : last;
};
/** Every how many months, as written; once a month when nothing is. */
const monthsOf = (value: unknown) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 && n <= 1200 ? n : 1;
};
/** The first time from `from` on, of something that began on `day` and comes back. */
export function nextTime(day: string, every: unknown, from: string): string {
  if (day >= from) return day;
  const months = monthsOf(every);
  const apart =
    (Number(from.slice(0, 4)) - Number(day.slice(0, 4))) * 12 +
    Number(from.slice(5, 7)) -
    Number(day.slice(5, 7));
  const times = Math.max(0, Math.floor(apart / months));
  const near = monthsAfter(day, times * months);
  return near >= from ? near : monthsAfter(day, (times + 1) * months);
}

export interface Ahead {
  /** What it adds before the span ends. */
  n: number;
  ids: string[];
}
/** What an entry adds each month, whatever the time between two: a year's worth, out of twelve. */
export const monthly = (amount: number, every: unknown) => amount / monthsOf(every);

/** What another collection adds after today and before the span ends; what is ended adds nothing. */
export function plannedOf(
  p: Planned,
  fields: TableField[],
  entries: TableEntry[],
  today: string,
  end: string,
  currency?: string | null,
): Ahead {
  const done = doneOf(fields);
  const out: Ahead = { n: 0, ids: [] };
  for (const e of entries) {
    const day = e.values[p.date];
    const held = e.values[p.amount] as { amount?: unknown; currency?: string } | number | null;
    const amount = Number(typeof held === 'object' && held ? held.amount : held);
    const other = typeof held === 'object' && held?.currency;
    if (typeof day !== 'string' || !Number.isFinite(amount)) continue;
    if ((currency && other && other !== currency) || (done && isDone(done, e.values))) continue;
    const from = addDays(today, 1);
    const on = p.every ? nextTime(day.slice(0, 10), e.values[p.every], from) : day.slice(0, 10);
    if (on < from || on > end) continue;
    out.n += amount;
    out.ids.push(e.id);
  }
  return out;
}

export interface Left {
  spent: number;
  planned: number;
  /** Under the limit once what is planned is counted; zero when nothing is left. */
  free: number;
  over: number;
  /** For each day that is left, today put aside. */
  perDay: number;
  end: string;
}
/** The same without decimals, the three parts still making the whole. */
export function inWhole(left: Left, target: number): Left {
  const [spent, planned] = [Math.round(left.spent), Math.round(left.planned)];
  const rest = Math.round(target) - spent - planned;
  return { ...left, spent, planned, free: Math.max(0, rest), over: Math.max(0, -rest) };
}
/** What is left under a limit until the span ends. */
export function leftUnder(
  c: Pick<ChartSettings, 'target' | 'by'>,
  spent: number,
  planned: number,
  today: string,
): Left {
  const step = c.by?.step ?? 'month';
  const end = addDays(addSteps(stepStart(today, step), step, 1), -1);
  const left = Math.round(((c.target ?? 0) - spent - planned) * 100) / 100;
  const days = Math.max(1, Math.round((Date.parse(end) - Date.parse(today)) / 86_400_000));
  const free = Math.max(0, left);
  return { spent, planned, free, over: Math.max(0, -left), perDay: free / days, end };
}
