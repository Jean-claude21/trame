import { describe, expect, it } from 'vitest';
import { computeEntry, evaluate, rollup } from './formula.ts';
import { formulasProblem, parseFormula, type Cv, type FieldLike } from './formula-parse.ts';

const TODAY = '2026-12-21';
const money = (cents: number, cur = 'EUR'): Cv => ({ t: 'money', cents, cur });
const run = (expr: string, scope: Record<string, Cv> = {}) => {
  const parsed = parseFormula(expr);
  if ('problem' in parsed) throw new Error(JSON.stringify(parsed.problem));
  return evaluate(parsed.node, (k) => scope[k], TODAY);
};

describe('the formula language (spec 029)', () => {
  it('computes amounts in cents, never in floating sums (C4)', () => {
    expect(run('price * qty', { price: money(1999), qty: { t: 'num', v: 3 } })).toEqual(
      money(5997),
    );
    expect(run('a + b', { a: money(10), b: money(20) })).toEqual(money(30));
    expect(run('a + b', { a: money(10), b: money(20, 'USD') })).toBeUndefined();
    expect(run('a / 3', { a: money(1000) })).toEqual(money(333));
    expect(run('a / b', { a: money(500), b: money(2000) })).toEqual({ t: 'num', v: 0.25 });
  });

  it('counts days, adds days, chooses with if, and says nothing for an empty field (C4)', () => {
    expect(run('days(due)', { due: { t: 'date', v: '2026-12-31' } })).toEqual({ t: 'num', v: 10 });
    expect(
      run('days(a, b)', { a: { t: 'date', v: '2026-12-01' }, b: { t: 'date', v: '2027-01-01' } }),
    ).toEqual({ t: 'num', v: 31 });
    expect(run('d + 7', { d: { t: 'date', v: '2026-12-28T09:30' } })).toEqual({
      t: 'date',
      v: '2027-01-04T09:30',
    });
    expect(run('if(n > 10, "beaucoup", "peu")', { n: { t: 'num', v: 12 } })).toEqual({
      t: 'text',
      v: 'beaucoup',
    });
    expect(run('si_vide + 1')).toBeUndefined();
    expect(run('empty(x)')).toEqual({ t: 'bool', v: true });
    expect(run('1 / 0')).toBeUndefined();
    expect(run('vrai et non faux')).toEqual({ t: 'bool', v: true });
    expect(run('round(10 / 3, 2)')).toEqual({ t: 'num', v: 3.33 });
    expect(run('max(a, b)', { a: money(5), b: money(9) })).toEqual(money(9));
    expect(run('3 × 2')).toEqual({ t: 'num', v: 6 });
  });

  it('refuses what does not parse, unknown fields and functions, and loops (C5)', () => {
    expect(parseFormula('1 +')).toEqual({ problem: { code: 'formula_syntax', at: 3 } });
    expect(parseFormula('foo(1)')).toEqual({
      problem: { code: 'formula_unknown_function', name: 'foo' },
    });
    expect(parseFormula('round()')).toEqual({ problem: { code: 'formula_arity', name: 'round' } });
    const fields: FieldLike[] = [
      { key: 'title', kind: 'text' },
      { key: 'a', kind: 'formula', expr: 'b + 1' },
      { key: 'b', kind: 'formula', expr: 'a + 1' },
    ];
    expect(formulasProblem(fields)).toMatchObject({ code: 'formula_cycle' });
    expect(formulasProblem([{ key: 'a', kind: 'formula', expr: 'nope * 2' }])).toEqual({
      code: 'formula_unknown_field',
      name: 'nope',
      key: 'a',
    });
  });

  it('rolls up: count, sum, average, minimum and maximum, dates included (C2, C3)', () => {
    const items = [money(1000), money(250), undefined];
    expect(rollup('count', items, { kind: 'money' })).toEqual({ t: 'num', v: 3 });
    expect(rollup('sum', items, { kind: 'money' })).toEqual(money(1250));
    expect(rollup('avg', items, { kind: 'money' })).toEqual(money(625));
    expect(rollup('sum', [], { kind: 'money', currency: 'XOF' })).toEqual(money(0, 'XOF'));
    expect(
      rollup(
        'max',
        [
          { t: 'date', v: '2026-01-02' },
          { t: 'date', v: '2026-03-01' },
        ],
        {
          kind: 'date',
        },
      ),
    ).toEqual({ t: 'date', v: '2026-03-01' });
  });

  it('gives an entry its computed values, formulas reading rollups and each other', () => {
    const out = computeEntry(
      [
        { key: 'price', kind: 'money', currency: 'EUR' },
        { key: 'qty', kind: 'number' },
        { key: 'paid', kind: 'rollup' },
        { key: 'total', kind: 'formula', expr: 'price * qty' },
        { key: 'left', kind: 'formula', expr: 'total - paid' },
      ],
      { price: { amount: '12.50', currency: 'EUR' }, qty: 4 },
      { paid: money(2000) },
      TODAY,
    );
    expect(out).toEqual({
      paid: { amount: '20.00', currency: 'EUR' },
      total: { amount: '50.00', currency: 'EUR' },
      left: { amount: '30.00', currency: 'EUR' },
    });
  });
});
