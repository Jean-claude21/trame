import { describe, expect, it } from 'vitest';
import { likeName, monthly, noticesOf, type ListSettings, type TableField } from './index.ts';

const TODAY = '2027-01-10';
const fields: TableField[] = [
  { key: 'title', label: 'Title', kind: 'text' },
  { key: 'amount', label: 'Amount', kind: 'money', currency: 'EUR' },
  { key: 'day', label: 'Day', kind: 'date' },
  { key: 'paid', label: 'Paid', kind: 'choice', options: ['Card', 'Cash'] },
];
const back: TableField[] = [
  { key: 'title', label: 'Title', kind: 'text' },
  { key: 'amount', label: 'Amount', kind: 'money', currency: 'EUR' },
  { key: 'next', label: 'Next', kind: 'date' },
  { key: 'every', label: 'Every', kind: 'number' },
  { key: 'ended', label: 'Ended', kind: 'checkbox' },
];
let n = 0;
const at = (title: string, day: string, amount: string, more = {}) => ({ id: `e${++n}`, values: { title, day, amount: { amount, currency: 'EUR' }, ...more } }); // prettier-ignore
const list: ListSettings = { type: 't', order: 'notice', planned: { type: 'p', amount: 'amount', date: 'next', every: 'every' } }; // prettier-ignore
const held = (title: string, amount: string, more = {}) => ({ id: `h-${title}`, values: { title, amount: { amount, currency: 'EUR' }, next: '2026-12-15', every: 1, ...more } }); // prettier-ignore
const find = (entries: ReturnType<typeof at>[], planned = [] as ReturnType<typeof held>[], l = list, known?: Set<string>) =>
  noticesOf(l, fields, entries, TODAY, { planned: { fields: back, entries: planned }, known }); // prettier-ignore

describe('what is worth a look (spec 139)', () => {
  it('what someone owes comes last, and leaves by itself once settled (spec 140)', () => {
    const shared: TableField[] = [
      ...fields,
      { key: 'with', label: 'W', kind: 'choice', options: [], split: { of: 'amount', settled: 'over' } },
      { key: 'over', label: 'O', kind: 'date' },
    ]; // prettier-ignore
    const held = [at('A', '2027-01-02', '23.40', { with: 'Zoé' }), at('B', '2027-01-03', '24.50', { with: 'Zoé' })]; // prettier-ignore
    const [owed] = noticesOf(list, shared, held, TODAY);
    expect(owed).toMatchObject({ kind: 'owed', name: 'Zoé', amount: 23.95, settled: 'over' });
    for (const e of held) Object.assign(e.values, { over: TODAY });
    expect(noticesOf(list, shared, held, TODAY)).toEqual([]);
  });
  it('B1: twice the same amount under the same name, within a day; an answer is kept', () => {
    const shop = [at('SHOP 12', '2027-01-08', '10'), at('Shop 7', '2027-01-08', '10')];
    const [one, ...rest] = find(shop);
    expect(rest).toEqual([]);
    expect(one).toMatchObject({ kind: 'twice', amount: 10, day: '2027-01-08', currency: 'EUR' });
    expect(one!.ids).toHaveLength(2);
    expect(find(shop, [], { ...list, seen: [one!.key] })).toEqual([]);
    expect(find([at('A', '2027-01-03', '10'), at('A', '2027-01-08', '10')])).toEqual([]);
    expect(find([at('A', '2027-01-08', '10'), at('A', '2027-01-08', '11')])).toEqual([]);
    expect(find([at('A', '2026-10-08', '10'), at('A', '2026-10-08', '10')])).toEqual([]);
    expect(find([at('A', '2027-01-08', '-10'), at('A', '2027-01-08', '-10')])).toEqual([]);
  });
  it('B2: what went up, against the list of what comes back', () => {
    const entries = [at('FILMS 99', '2026-12-15', '15.99')];
    expect(find(entries, [held('Films', '13.49')])[0]).toMatchObject({ kind: 'more', name: 'Films', was: 13.49, amount: 15.99, held: 'h-Films', day: '2027-01-15' }); // prettier-ignore
    expect(find(entries, [held('Films', '15.99')])).toEqual([]);
    expect(find(entries, [held('Films', '18')])).toEqual([]);
    expect(find(entries, [held('Films', '13.49', { ended: true })])).toEqual([]);
  });
  it('B3: what comes back by itself is found, and only that', () => {
    const gym = ['2026-11-12', '2026-12-12'].map((d) => at('GYM', d, '29.90'));
    expect(find(gym)[0]).toMatchObject({
      kind: 'again',
      every: 1,
      amount: 29.9,
      day: '2027-01-12',
    });
    expect(find(gym, [held('Gym', '29.90')])).toEqual([]);
    const phone = ['2026-10-20', '2026-11-20', '2026-12-20'].map((d, i) => at('Phone', d, `${18 + i}`)); // prettier-ignore
    expect(find(phone)[0]).toMatchObject({ kind: 'again', every: 1, amount: 20 });
    expect(find(phone.slice(1))).toEqual([]);
    const year = ['2026-01-05', '2027-01-05'].map((d) => at('Cover', d, '90'));
    expect(find(year)[0]).toMatchObject({ kind: 'again', every: 12, day: '2028-01-05' });
    // A shop one goes to often has no rhythm, and what stopped is over.
    expect(find([...gym, at('GYM', '2026-12-20', '29.90')])).toEqual([]);
    expect(find(['2026-08-12', '2026-09-12'].map((d) => at('GYM', d, '29.90')))).toEqual([]);
  });
  it('B4: written here, and nothing at the bank after some days', () => {
    const ask = { ...list, alone: { field: 'paid', value: 'Cash', ask: 'Cash?' } };
    const [market, bank] = [at('Market', '2027-01-04', '12'), at('Shop', '2027-01-04', '8')];
    const known = new Set([bank.id]);
    expect(find([market, bank], [], ask, known)).toMatchObject([{ kind: 'alone', ids: [market.id], since: 6 }]); // prettier-ignore
    // Not filled by a tool, already said, or too soon: nothing is asked.
    expect(find([market, bank], [], ask)).toEqual([]);
    expect(find([at('M', '2027-01-04', '12', { paid: 'Cash' })], [], ask, known)).toEqual([]);
    expect(find([at('M', '2027-01-08', '12')], [], ask, known)).toEqual([]);
  });
  it('a name without what changes, and a yearly amount by month', () => {
    expect(likeName('Café  n°12 *PARIS 0981')).toBe('cafe n paris');
    expect(monthly(240, 12)).toBe(20);
    expect(monthly(30, null)).toBe(30);
  });
});
