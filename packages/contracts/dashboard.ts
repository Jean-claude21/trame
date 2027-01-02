import {
  addSteps,
  addDays,
  chartBy,
  chartOf,
  chartProblem,
  chartSplit,
  measureOps,
  startingChart,
  type ChartSettings,
} from './chart.ts';
import { nextTime } from './coming.ts';
import type { Block, ListSettings, Period } from './layout.ts';
import {
  canGroup,
  dateOf,
  doneOf,
  happenedOn,
  isDone,
  stageOf,
  type TableEntry,
  type TableField,
} from './table.ts';
import { stepStart } from './table-rows.ts';

/**
 * A dashboard that composes itself (spec 088). Every rule reads the kinds of the fields and what the
 * entries hold, never what a collection is about: free, immediate, and the same for everyone.
 */
export interface CardType {
  id: string;
  fields: TableField[];
}
export interface CardEntry extends TableEntry {
  typeId: string;
  createdAt: string | Date;
}
/** A card that holds its own settings, not a saved view nor one of Trame's own blocks. */
export type OwnCard = Exclude<Block, { view: string } | { show: string }>;
export const isOwnCard = (b: Block): b is OwnCard => 'chart' in b || 'list' in b;
export const cardType = (b: OwnCard) => ('chart' in b ? b.chart.type : b.list.type);

/** The days a period covers, up to today. */
export function periodSpan(period: Period, today: string): { from: string; to: string } {
  const month = stepStart(today, 'month');
  const from = {
    '30d': addDays(today, -29),
    '3m': addSteps(month, 'month', -2),
    '12m': addSteps(month, 'month', -11),
    year: stepStart(today, 'year'),
  }[period];
  return { from, to: today };
}

const dayOf = (field: TableField | null, e: TableEntry) => {
  const value = field && e.values[field.key];
  return typeof value === 'string' ? value.slice(0, 10) : null;
};

/** When an entry of « what comes next » is due: its next time when it comes back, else its date. */
export function comingOn(
  list: ListSettings,
  fields: TableField[],
  e: TableEntry,
  today: string,
): string | null {
  const date = dateOf(fields);
  const value = date && e.values[date.key];
  if (typeof value !== 'string') return null;
  return list.every ? nextTime(value.slice(0, 10), e.values[list.every], today) : value;
}

/**
 * The entries of a list card: what comes next, soonest first and without what is done; else the
 * latest, by their date once it has come, by the day they were written otherwise.
 */
export function listOf<E extends CardEntry>(
  list: ListSettings,
  fields: TableField[],
  entries: E[],
  today: string,
  period?: Period,
): E[] {
  if (list.order === 'coming') {
    const done = doneOf(fields);
    const next = (e: E) => comingOn(list, fields, e, today) ?? '';
    return entries
      .filter((e) => next(e) >= today && !(done && isDone(done, e.values)))
      .sort((a, b) => next(a).localeCompare(next(b)));
  }
  const date = happenedOn(fields);
  const written = (e: E) => new Date(e.createdAt).toISOString();
  const when = (e: E) => dayOf(date, e) ?? written(e).slice(0, 10);
  const span = period && periodSpan(period, today);
  return entries
    .filter((e) => when(e) <= today && (!span || when(e) >= span.from))
    .sort((a, b) => when(b).localeCompare(when(a)) || written(b).localeCompare(written(a)));
}

/** What a card asks that these fields cannot give, or null. */
export function cardProblem(
  fields: TableField[],
  card: OwnCard,
): { code: string; field: string } | null {
  if ('chart' in card) return chartProblem(fields, card.chart);
  if (card.list.order === 'coming' && !dateOf(fields)) return { code: 'list_date', field: 'order' };
  const gone = card.list.columns?.find((key) => !fields.some((f) => f.key === key));
  return gone === undefined ? null : { code: 'unknown_field', field: gone };
}

/** The blocks that still hold: a collection or a field removed since takes its card away. */
export const soundBlocks = (blocks: Block[], types: CardType[]) =>
  blocks.filter((b) => {
    if (!isOwnCard(b)) return true;
    const type = types.find((t) => t.id === cardType(b));
    return Boolean(type && !cardProblem(type.fields, b));
  });

/** How an amount or a number reads best: a share or a mark is averaged, the rest is added up. */
const measureOf = (field: TableField | undefined): ChartSettings['measure'] => {
  if (!field) return { op: 'count' };
  const style = (field as { style?: string }).style;
  return { op: style === 'percent' || style === 'bar' ? 'avg' : 'sum', field: field.key };
};

export type CardKind = 'figure' | 'chart' | 'list';
export interface Suggested {
  card: OwnCard;
  kind: CardKind;
  /** Higher is worth more: what the proposal takes first. */
  worth: number;
}

/**
 * Every card one collection makes possible, the most telling first. With entries, a card is kept only
 * when they have something to show in it; without any, the fields are enough.
 */
export function cardsOf(type: CardType, entries: CardEntry[], today: string): Suggested[] {
  const { id, fields } = type;
  const mine = entries.filter((e) => e.typeId === id);
  const amounts = fields.filter((f) => measureOps(f).length);
  const amount = amounts.find((f) => f.kind === 'money') ?? amounts[0];
  const date = dateOf(fields);
  const past = fields.find((f) => f.kind === 'date' && !f.deadline);
  const stage = stageOf(fields);
  const groups = fields.filter(
    (f) => canGroup(f) && f.key !== 'title' && ['choice', 'link', 'person'].includes(f.kind),
  );
  const over = past && ({ field: past.key, step: 'month' } as const);
  const out: Suggested[] = [];
  const add = (kind: CardKind, worth: number, card: OwnCard) =>
    void out.push({ kind, worth, card });
  const draw = (worth: number, size: Block['size'], chart: Omit<ChartSettings, 'type'>) =>
    add(chart.form === 'figure' ? 'figure' : 'chart', worth, {
      chart: { type: id, ...chart },
      size,
    });

  for (const [i, field] of amounts.entries())
    draw(field === amount ? 100 : 40 - i, 's', {
      form: 'figure',
      measure: measureOf(field),
      ...(over ? { by: over } : {}),
    });
  draw(amount ? 60 : 90, 's', { form: 'figure', measure: { op: 'count' } });
  if (over) {
    if (amount) draw(95, 'm', { form: 'line', measure: measureOf(amount), by: over });
    draw(amount ? 30 : 80, 'm', { form: 'columns', measure: { op: 'count' }, by: over });
    draw(20, 'l', { form: 'days', measure: { op: 'count' }, by: { field: past.key, step: 'day' } });
  }
  for (const [i, field] of groups.entries()) {
    const staged = field.key === stage?.key;
    if (amount)
      draw(85 - i, 'm', { form: 'bars', measure: measureOf(amount), by: { field: field.key } });
    draw((amount ? 45 : 88) - i, 'm', {
      form: staged ? 'columns' : 'bars',
      measure: { op: 'count' },
      by: { field: field.key },
    });
  }
  if (date)
    add('list', date.deadline ? 92 : 50, { list: { type: id, order: 'coming' }, size: 'm' });
  add('list', 55, { list: { type: id, order: 'latest' }, size: 'm' });

  return out
    .filter(({ card }) => !cardProblem(fields, card))
    .filter(({ card }) => !mine.length || tells(card, fields, mine, today))
    .sort((a, b) => b.worth - a.worth);
}

/** Whether these entries have something to show in a card. */
function tells(card: OwnCard, fields: TableField[], entries: CardEntry[], today: string): boolean {
  if ('list' in card) return listOf(card.list, fields, entries, today).length > 0;
  const data = chartOf(card.chart, fields, entries, today);
  if (data.currencies.length) return false;
  if (card.chart.form === 'figure') return data.total.n !== null && data.total.ids.length > 0;
  // One bar or one point compares nothing.
  const full = data.points.filter((p) => p.ids.length && p.n);
  return full.length >= (card.chart.form === 'days' ? 5 : 2);
}

/** The most cards a proposal holds: more is a wall, not an answer. */
const MOST = 8;
const MOST_FIGURES = 3;

/**
 * A dashboard for these collections: a few figures, what comes next along the whole width, then what
 * moves, what is shared out and what was last written. The fullest collections speak first, and none takes all the room.
 */
export function proposeBlocks(types: CardType[], entries: CardEntry[], today: string): OwnCard[] {
  const count = (t: CardType) => entries.filter((e) => e.typeId === t.id).length;
  const filled = types.filter((t) => count(t));
  const from = [...(filled.length ? filled : types)]
    .sort((a, b) => count(b) - count(a))
    .slice(0, 4);
  const each = from.map((t) => cardsOf(t, entries, today));
  /** One from each collection in turn, until there is enough. */
  const take = (kind: (s: Suggested) => boolean, most: number) => {
    const lists = each.map((all) => all.filter(kind));
    const out: OwnCard[] = [];
    for (let i = 0; out.length < most && lists.some((l) => l[i]); i++)
      for (const list of lists) if (list[i] && out.length < most) out.push(list[i]!.card);
    return out;
  };
  const figures = take((s) => s.kind === 'figure', MOST_FIGURES);
  const coming = take((s) => 'list' in s.card && s.card.list.order === 'coming', 1);
  const latest = take((s) => 'list' in s.card && s.card.list.order === 'latest', 1);
  const charts = take(
    (s) => s.kind === 'chart' && s.worth > 40,
    Math.min(4, MOST - figures.length - coming.length - latest.length),
  );
  const rest = [...charts, ...latest];
  const sized = (cards: OwnCard[], size: Block['size']) =>
    cards.map((c) => ({ ...c, size }) as OwnCard);
  // Three figures share the row, or two; one alone shares it with the next card.
  const first = figures.length === 1 ? [...figures, ...rest.splice(0, 1)] : figures;
  // An odd card out would leave a hole: the first one takes the whole row.
  const alone = rest.splice(0, rest.length % 2);
  return [
    ...sized(first, (['l', 'l', 'm', 's'] as const)[first.length]!),
    // The thread reads from left to right (spec 142).
    ...sized(coming, 'l'),
    ...sized(alone, 'l'),
    ...sized(rest, 'm'),
  ];
}

/**
 * The same card for another collection: the same field, else one of the same name, else one that plays
 * the same part; a form its fields cannot give becomes the nearest one they can. Never a broken card.
 */
export function retarget(card: OwnCard, from: CardType | undefined, to: CardType): OwnCard {
  const alike = (key: string | undefined, among: TableField[]) => {
    const was = from?.fields.find((f) => f.key === key);
    if (!key) return undefined;
    return (
      among.find((f) => f.key === key && f.kind === (was?.kind ?? f.kind)) ??
      among.find((f) => was && f.label.toLowerCase() === was.label.toLowerCase()) ??
      among.find((f) => was && f.kind === was.kind) ??
      among[0]
    );
  };
  if ('list' in card) {
    const order = card.list.order === 'coming' && !dateOf(to.fields) ? 'latest' : card.list.order;
    const columns = card.list.columns?.flatMap((key) => {
      const was = from?.fields.find((f) => f.key === key);
      const same = to.fields.find(
        (f) => f.key === key || (was && f.label.toLowerCase() === was.label.toLowerCase()),
      );
      return same ? [same.key] : [];
    });
    return {
      ...card,
      list: { type: to.id, order, ...(columns?.length ? { columns: [...new Set(columns)] } : {}) },
    };
  }
  const { chart } = card;
  const measured = alike(
    chart.measure.field,
    to.fields.filter((f) => measureOps(f).includes(chart.measure.op)),
  );
  const over = alike(chart.by?.field, chartBy(chart.form, to.fields));
  const split = to.fields.find((f) => f.key === chart.split && chartSplit(to.fields).includes(f));
  const next: ChartSettings = {
    type: to.id,
    form: chart.form,
    measure: measured ? { op: chart.measure.op, field: measured.key } : { op: 'count' },
    ...(over
      ? {
          by: {
            field: over.key,
            ...(over.kind === 'date' ? { step: chart.by?.step ?? 'month' } : {}),
          },
        }
      : {}),
    ...(split && split.key !== over?.key ? { split: split.key } : {}),
    ...(chart.target === undefined ? {} : { target: chart.target }),
  };
  const sound = [
    next,
    startingChart(to, chart.form),
    startingChart(to, 'columns'),
    startingChart(to, 'bars'),
    { type: to.id, form: 'figure', measure: { op: 'count' } } as ChartSettings,
  ].find((c): c is ChartSettings => c !== null && !chartProblem(to.fields, c))!;
  return { ...card, chart: sound };
}
