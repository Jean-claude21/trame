import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chartOut, noticeLine } from './charts.ts';
import type { Table } from './tables.ts';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const fields = [
  { key: 'title', label: 'Title', kind: 'text' },
  { key: 'n', label: 'Hours', kind: 'number' },
  { key: 'day', label: 'Day', kind: 'date' },
  { key: 'every', label: 'Every', kind: 'number' },
];
const table = (n: number, rows: [string, number][]) =>
  ({
    type: { id: id(n), name: `List ${n}`, fields },
    names: {},
    entries: rows.map(([day, hours], i) => ({
      id: `${n}-${i}`,
      typeId: id(n),
      createdAt: '2027-01-01T00:00:00Z',
      values: { title: 'x', n: hours, day, every: 1 },
    })),
  }) as unknown as Table;
const chart = {
  type: id(1),
  form: 'progress' as const,
  measure: { op: 'sum' as const, field: 'n' },
  by: { field: 'day', step: 'month' as const },
  target: 100,
  limit: true,
  planned: { type: id(2), amount: 'n', date: 'day', every: 'every' },
};

describe('a limit, as an assistant reads it (spec 138)', () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date('2027-01-11T12:00:00Z') }));
  afterEach(() => void vi.useRealTimers());
  const other = table(2, [
    ['2026-11-20', 10],
    ['2026-11-05', 7],
  ]);
  const said = (spent: number) =>
    chartOut(table(1, [['2027-01-03', spent], ['2026-12-30', 50]]), chart, 'Month', undefined, other).lines.join('\n'); // prettier-ignore

  it('A9: what is left, a day, until when, and what is planned', () => {
    expect(said(30)).toContain('Left under the limit: 60, 3 a day until 2027-01-31, with 10 already planned.'); // prettier-ignore
  });
  it('A9: by how much it is passed', () => {
    expect(said(95)).toContain('Over the limit by 5 until 2027-01-31, with 10 already planned.');
  });

  it('B6: what is worth a look, in words (spec 139)', () => {
    const list = { type: id(1), order: 'notice' as const, planned: chart.planned };
    const mine = table(1, [
      ['2027-01-09', 8],
      ['2027-01-09', 8],
    ]);
    const line = (t: Table) =>
      noticeLine('Look', list, t.type.fields, t.entries, '2027-01-11', null);
    expect(line(mine)).toBe('Look (1): x 8 twice around 2027-01-09');
    expect(line(table(1, [['2027-01-09', 8]]))).toBe('Look (0): nothing unusual');
    // Who owes what, and what settles it (spec 140).
    const shared = table(1, [['2027-01-09', 9]]);
    const fields = shared.type.fields;
    fields.push({ key: 'with', label: 'W', kind: 'choice', options: ['Zoé'], multiple: false, split: { of: chart.measure.field!, settled: 'over' } }); // prettier-ignore
    shared.entries[0]!.values.with = 'Zoé';
    expect(line(shared)).toContain('Zoé owes them 4.5 for 1 shared entries not settled yet (settled: fill over on each)'); // prettier-ignore
  });
});
