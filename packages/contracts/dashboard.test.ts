import { describe, expect, it } from 'vitest';
import {
  cardProblem,
  cardsOf,
  cardType,
  listOf,
  periodSpan,
  proposeBlocks,
  retarget,
  soundBlocks,
  type CardEntry,
  type CardType,
  type OwnCard,
} from './dashboard.ts';
import { chartOf, type ChartSettings } from './chart.ts';
import type { TableField } from './table.ts';

const TODAY = '2026-12-29';
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const title: TableField = { key: 'title', label: 'Nom', kind: 'text' };
const spent: CardType = {
  id: id(1),
  fields: [
    title,
    { key: 'on', label: 'Date', kind: 'date' },
    { key: 'cost', label: 'Montant', kind: 'money', currency: 'EUR' },
    { key: 'cat', label: 'Catégorie', kind: 'choice', options: ['A', 'B', 'C'] },
  ],
};
const earned: CardType = {
  id: id(2),
  fields: [
    title,
    { key: 'day', label: 'Reçu le', kind: 'date' },
    { key: 'sum', label: 'Montant', kind: 'money', currency: 'EUR' },
    { key: 'from', label: 'Origine', kind: 'choice', options: ['X', 'Y'] },
  ],
};
const todo: CardType = {
  id: id(3),
  fields: [
    title,
    { key: 'due', label: 'Pour le', kind: 'date', deadline: true },
    { key: 'ok', label: 'Fait', kind: 'checkbox' },
  ],
};
const plain: CardType = { id: id(4), fields: [title] };
let n = 0;
const entry = (type: CardType, values: Record<string, unknown>): CardEntry => ({
  id: `e${++n}`,
  typeId: type.id,
  createdAt: `2026-12-${String(10 + (n % 15)).padStart(2, '0')}T10:00:00Z`,
  values: { title: `E${n}`, ...values },
});
const eur = (amount: string) => ({ amount, currency: 'EUR' });
const spending = [
  entry(spent, { on: '2026-10-05', cost: eur('10.10'), cat: 'A' }),
  entry(spent, { on: '2026-11-05', cost: eur('20.20'), cat: 'B' }),
  entry(spent, { on: '2026-12-05', cost: eur('30.30'), cat: 'A' }),
  entry(spent, { on: '2026-12-20', cost: eur('5'), cat: 'B' }),
];
const say = (c: OwnCard) =>
  'chart' in c ? `${c.chart.form} ${c.chart.measure.op} ${c.chart.by?.field ?? '-'}` : c.list.order;

describe('a dashboard that composes itself (spec 088)', () => {
  it('T1: reads the kinds of the fields: what moves, what is shared out, what was last written', () => {
    const cards = proposeBlocks([spent], spending, TODAY);
    expect(cards.map(say)).toEqual([
      'figure sum on',
      'figure count -',
      'line sum on',
      'bars sum cat',
      'columns count cat',
      'latest',
    ]);
    // Every row is full.
    const wide = { s: 2, m: 3, w: 4, l: 6 };
    expect(cards.reduce((sum, c) => sum + wide[c.size], 0) % 6).toBe(0);
  });
  it('T1: gives each collection its turn, the fullest first, and stays short', () => {
    const more = [entry(todo, { due: '2027-01-03' }), entry(todo, { due: '2026-12-30', ok: true })];
    const cards = proposeBlocks([todo, spent, plain], [...spending, ...more], TODAY);
    expect(cards.length).toBeLessThanOrEqual(8);
    expect(cards.map(say)).toContain('coming');
    expect(new Set(cards.map(cardType))).toEqual(new Set([spent.id, todo.id]));
    expect(cardType(cards[0]!)).toBe(spent.id);
  });
  it('E1: draws what comes next along the whole width, right after the figures, and leaves no hole', () => {
    const due = [entry(todo, { due: '2027-01-03' }), entry(todo, { due: '2027-01-09' })];
    const wide = { s: 2, m: 3, w: 4, l: 6 };
    for (const entries of [due, [...spending, ...due]]) {
      const cards = proposeBlocks([todo, spent], entries, TODAY);
      expect(cards.find((c) => say(c) === 'coming')?.size).toBe('l');
      let row = 0;
      for (const c of cards) {
        row = row === 6 ? 0 : row;
        expect((row += wide[c.size])).toBeLessThanOrEqual(6);
      }
      expect(row).toBe(6);
    }
  });
  it('T2: never proposes what has nothing to show; without any entry, the fields are enough', () => {
    const one = [spending[0]!];
    expect(proposeBlocks([spent], one, TODAY).map(say)).not.toContain('line sum on');
    expect(proposeBlocks([spent], [], TODAY).map(say)).toContain('line sum on');
    // Everything is over: nothing comes next.
    const over = [entry(todo, { due: '2026-01-01' }), entry(todo, { due: '2027-01-01', ok: true })];
    expect(cardsOf(todo, over, TODAY).map((s) => say(s.card))).not.toContain('coming');
    // Several currencies: no total is true.
    const mixed = [
      ...spending,
      entry(spent, { cost: { amount: '1', currency: 'USD' }, on: TODAY }),
    ];
    expect(cardsOf(spent, mixed, TODAY).some((s) => say(s.card).startsWith('bars sum'))).toBe(
      false,
    );
    expect(proposeBlocks([plain], [entry(plain, {})], TODAY).map(say)).toEqual([
      'figure count -',
      'latest',
    ]);
    expect(proposeBlocks([], [], TODAY)).toEqual([]);
  });
  it('T4: keeps its meaning on another collection, and never breaks', () => {
    const line: OwnCard = {
      chart: {
        type: spent.id,
        form: 'line',
        measure: { op: 'sum', field: 'cost' },
        by: { field: 'on', step: 'month' },
        split: 'cat',
      },
      size: 'l',
    };
    expect(retarget(line, spent, earned)).toEqual({
      chart: {
        type: earned.id,
        form: 'line',
        measure: { op: 'sum', field: 'sum' },
        by: { field: 'day', step: 'month' },
      },
      size: 'l',
    });
    const every = [spent, earned, todo, plain];
    for (const from of every)
      for (const to of every)
        for (const { card } of cardsOf(from, [], TODAY)) {
          const next = retarget(card, from, to);
          expect(cardType(next)).toBe(to.id);
          expect(cardProblem(to.fields, next)).toBeNull();
        }
    const list: OwnCard = {
      list: { type: spent.id, order: 'latest', columns: ['cost', 'cat'] },
      size: 'm',
    };
    expect(retarget(list, spent, earned)).toMatchObject({ list: { columns: ['sum'] } });
  });
  it('T7, T12: covers the period asked, compared with as many days before', () => {
    expect(periodSpan('30d', TODAY)).toEqual({ from: '2026-11-30', to: TODAY });
    expect(periodSpan('3m', TODAY).from).toBe('2026-10-01');
    expect(periodSpan('12m', TODAY).from).toBe('2026-01-01');
    const chart = (more: Partial<ChartSettings>): ChartSettings => ({
      type: spent.id,
      form: 'figure',
      measure: { op: 'sum', field: 'cost' },
      ...more,
    });
    const draw = (c: ChartSettings, period: Parameters<typeof periodSpan>[0]) =>
      chartOf(c, spent.fields, spending, TODAY, { period: periodSpan(period, TODAY) });
    const figure = draw(chart({}), '30d');
    expect(figure.total.exact).toEqual(eur('35.30'));
    expect(figure.previous).toMatchObject({
      exact: eur('20.20'),
      from: '2026-10-31',
      to: '2026-11-29',
    });
    const by = { field: 'on', step: 'month' } as const;
    const line = draw(chart({ form: 'line', by }), '12m');
    expect(line.points).toHaveLength(12);
    expect(line.points[0]).toMatchObject({ value: '2026-01-01', ids: [] });
    expect(line.points.at(-1)!.exact).toEqual(eur('35.30'));
    // Spread over something else, only what happened then is counted.
    const bars = draw(chart({ form: 'bars', by: { field: 'cat' } }), '30d');
    expect(bars.points.map((p) => p.exact)).toEqual([eur('30.30'), eur('5.00')]);
    // A target keeps its own days.
    const goal = chart({ form: 'progress', by, target: 100 });
    expect(draw(goal, '12m').total).toEqual(chartOf(goal, spent.fields, spending, TODAY).total);
  });
  it('lists the latest by their date, and what comes next without what is done', () => {
    const latest = listOf(
      { type: spent.id, order: 'latest' },
      spent.fields,
      spending,
      TODAY,
      '30d',
    );
    expect(latest.map((e) => e.values.on)).toEqual(['2026-12-20', '2026-12-05']);
    const due = [
      entry(todo, { due: '2027-02-01' }),
      entry(todo, { due: TODAY }),
      entry(todo, { due: '2027-01-01', ok: true }),
      entry(todo, {}),
    ];
    const coming = listOf({ type: todo.id, order: 'coming' }, todo.fields, due, TODAY, '30d');
    expect(coming.map((e) => e.values.due)).toEqual([TODAY, '2027-02-01']);
  });
  it('T9: takes away the card of a field or a collection removed since', () => {
    const cards = proposeBlocks([spent], spending, TODAY);
    const less = { ...spent, fields: spent.fields.filter((f) => f.key !== 'cost') };
    const kept = soundBlocks([{ show: 'figures', size: 'l' }, ...cards], [less]);
    expect(kept.map((b) => ('show' in b ? b.show : say(b as OwnCard)))).toEqual([
      'figures',
      'figure count -',
      'columns count cat',
      'latest',
    ]);
    expect(soundBlocks(cards, [])).toEqual([]);
  });
});
