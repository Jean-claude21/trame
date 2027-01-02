import { describe, expect, it } from 'vitest';
import { addUp, owedOf, shareOf } from './parts.ts';
import type { TableField } from './table.ts';

const eur = (amount: string) => ({ amount, currency: 'EUR' });
const fields: TableField[] = [
  { key: 'title', label: 'T', kind: 'text' },
  { key: 'sum', label: 'S', kind: 'money' },
  { key: 'with', label: 'W', kind: 'choice', split: { of: 'sum', settled: 'over' } },
  { key: 'over', label: 'O', kind: 'date' },
];
const e = (id: string, values: Record<string, unknown>) => ({ id, values });

describe('parts and shares (spec 140)', () => {
  it('C3: says what is missing, or too much, to the cent', () => {
    const five = ['3.20', '3.10', '6.90', '2.70', '7.50'].map(eur);
    expect(addUp(five, eur('23.40'))).toEqual({ sum: 23.4, gap: 0 });
    expect(addUp(five.slice(1), eur('23.40')).gap).toBe(3.2);
    expect(addUp([0.1, 0.2], 0.25).gap).toBe(-0.05);
    expect(addUp([1], undefined).gap).toBeNull();
  });
  it('C5: equal parts; the odd cent stays with who paid', () => {
    expect(shareOf(eur('23.40'), 1)).toBe(11.7);
    expect(shareOf(eur('0.05'), 1)).toBe(0.02);
    expect(shareOf(eur('10.00'), 2)).toBe(3.33);
  });
  it('C6: what each one owes, without what is settled, alone or given back', () => {
    const list = [
      e('a', { sum: eur('23.40'), with: 'Zoé' }),
      e('b', { sum: eur('24.50'), with: 'Zoé' }),
      e('c', { sum: eur('50.00'), with: 'Zoé', over: '2027-01-01' }),
      e('d', { sum: eur('9.00') }),
      e('f', { sum: { amount: '8.00', currency: 'USD' }, with: 'Zoé' }),
      e('g', { sum: eur('12.00'), with: 'Tom' }),
      e('h', { sum: eur('-12.00'), with: 'Tom' }),
    ];
    expect(owedOf(fields, list)).toEqual([
      { name: 'Zoé', currency: 'EUR', amount: 23.95, ids: ['a', 'b'] },
      { name: 'Zoé', currency: 'USD', amount: 4, ids: ['f'] },
    ]);
    expect(owedOf(fields.slice(0, 2), list)).toEqual([]);
  });
});
