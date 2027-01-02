import { describe, expect, it } from 'vitest';
import {
  chartOf,
  comingOn,
  inWhole,
  leftUnder,
  listOf,
  nextTime,
  plannedOf,
  type TableField,
} from './index.ts';

const fields: TableField[] = [
  { key: 'title', label: 'Title', kind: 'text' },
  { key: 'amount', label: 'Amount', kind: 'money', currency: 'EUR' },
  { key: 'next', label: 'Next', kind: 'date' },
  { key: 'every', label: 'Every', kind: 'number' },
  { key: 'ended', label: 'Ended', kind: 'checkbox' },
];
const one = (id: string, next: string, amount: string, more = {}) => ({ id, typeId: 't', createdAt: '2027-01-01', values: { title: id, next, amount: { amount, currency: 'EUR' }, ...more } }); // prettier-ignore
const plan = { type: 't', amount: 'amount', date: 'next', every: 'every' };
const ids = (list: { id: string }[]) => list.map((e) => e.id);

describe('what comes back, and what is left (spec 138)', () => {
  it('A2: the next time, the end of a short month included', () => {
    expect(nextTime('2026-10-12', 1, '2027-01-10')).toBe('2027-01-12');
    expect(nextTime('2026-10-12', 1, '2027-01-13')).toBe('2027-02-12');
    expect(nextTime('2026-10-31', 1, '2027-02-01')).toBe('2027-02-28');
    expect(nextTime('2026-10-31', 1, '2027-03-01')).toBe('2027-03-31');
    expect(nextTime('2026-03-05', 12, '2027-01-10')).toBe('2027-03-05');
    expect(nextTime('2026-12-15', 3, '2027-01-10')).toBe('2027-03-15');
    expect(nextTime('2027-02-01', 1, '2027-01-10')).toBe('2027-02-01');
    // Nothing written, or nonsense: once a month.
    for (const every of [undefined, null, 0, -2, 'x'])
      expect(nextTime('2026-12-15', every, '2027-01-10')).toBe('2027-01-15');
  });
  it('A1, A2: planned once each, never for a day gone, nor once it is ended', () => {
    const entries = [
      one('gym', '2026-11-12', '29.90'),
      one('films', '2026-12-15', '15.99', { every: 1 }),
      one('year', '2026-03-20', '90', { every: 12 }),
      one('gone', '2026-12-05', '10'),
      one('today', '2026-12-10', '5'),
      one('ended', '2026-12-20', '18', { ended: true }),
      one('wrong', '2026-12-20', 'x'),
    ];
    const ahead = plannedOf(plan, fields, entries, '2027-01-10', '2027-01-31', 'EUR');
    expect(ahead.ids).toEqual(['gym', 'films']);
    expect(ahead.n).toBeCloseTo(45.89);
    expect(plannedOf(plan, fields, entries, '2027-01-10', '2027-01-31', 'XOF').ids).toEqual([]);
    const list = { type: 't', order: 'coming', every: 'every' } as const;
    expect(ids(listOf(list, fields, entries, '2027-01-10')).slice(0, 4)).toEqual(['today', 'gym', 'films', 'wrong']); // prettier-ignore
    expect(comingOn(list, fields, entries[2]!, '2027-01-10')).toBe('2027-03-20');
    // Without a time to come back, a date gone is gone.
    expect(listOf({ type: 't', order: 'coming' }, fields, entries, '2027-01-10')).toEqual([]);
  });
  it('A1, A3: the three figures make the whole, and a passed limit is said', () => {
    const c = { target: 1800, by: { field: 'day', step: 'month' as const } };
    expect(leftUnder(c, 1086, 64, '2027-01-10')).toMatchObject({ free: 650, over: 0, perDay: 650 / 21, end: '2027-01-31' }); // prettier-ignore
    expect(leftUnder(c, 1790, 64, '2027-01-10')).toMatchObject({ free: 0, over: 54, perDay: 0 });
    const left = leftUnder(c, 834.8, 31.6, '2027-01-10');
    expect(inWhole(left, 1800)).toMatchObject({ spent: 835, planned: 32, free: 933, over: 0 });
    expect(leftUnder(c, 1700, 0, '2027-01-31')).toMatchObject({ free: 100, perDay: 100 });
  });
  it('A5: bars of this month count this month only', () => {
    const entries = [one('a', '2027-01-03', '10'), one('b', '2026-12-31', '20')];
    const bars = { type: 't', form: 'bars', measure: { op: 'sum', field: 'amount' }, by: { field: 'ended' } } as const; // prettier-ignore
    expect(chartOf({ ...bars, during: 'month' }, fields, entries, '2027-01-10').total.n).toBe(10);
    expect(chartOf(bars, fields, entries, '2027-01-10').total.n).toBe(30);
  });
});
