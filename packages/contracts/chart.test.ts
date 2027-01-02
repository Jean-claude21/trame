import { describe, expect, it } from 'vitest';
import {
  addSteps,
  chartForms,
  chartOf,
  chartProblem,
  MAX_BARS,
  MAX_SERIES,
  startingChart,
  ticksOf,
  type ChartSettings,
} from './chart.ts';
import { summarize } from './table-rows.ts';
import type { TableEntry, TableField } from './table.ts';

const F: TableField[] = [
  { key: 'title', label: 'Name', kind: 'text' },
  { key: 'cost', label: 'Cost', kind: 'money', currency: 'EUR' },
  { key: 'on', label: 'On', kind: 'date' },
  { key: 'state', label: 'State', kind: 'choice', options: ['new', 'going', 'over'] },
  { key: 'tags', label: 'Tags', kind: 'choice', options: ['x', 'y'], multiple: true },
  { key: 'to', label: 'To', kind: 'link' },
];
const TYPE = { id: '6f4f1c2e-0000-4000-8000-000000000001', fields: F };
const eur = (amount: string, currency = 'EUR') => ({ amount, currency });
const e = (id: string, values: TableEntry['values']): TableEntry => ({ id, values });
const E = [
  e('a', { cost: eur('0.10'), on: '2026-01-10', state: 'new', to: 'p' }),
  e('b', { cost: eur('0.20'), on: '2026-01-31', state: 'over', to: 'q' }),
  e('c', { cost: eur('5'), on: '2026-03-02', state: 'new', tags: ['x', 'y'] }),
  e('d', { cost: eur('7'), state: 'new' }),
];
const chart = (c: Partial<ChartSettings>): ChartSettings => ({
  type: TYPE.id,
  form: 'columns',
  measure: { op: 'sum', field: 'cost' },
  by: { field: 'on', step: 'month' },
  ...c,
});
const today = '2026-03-15';

describe('charts (spec 042)', () => {
  it('gives the table its own figure, to the cent (C2)', () => {
    const d = chartOf(chart({ form: 'figure', by: undefined }), F, E, today);
    expect(d.total.exact).toEqual(summarize('sum', F[1]!, E));
    expect(chartOf(chart({}), F, E, today).points[0]!.exact).toEqual(eur('0.30'));
  });

  it('keeps empty periods, tells the undated (C3, C4)', () => {
    const d = chartOf(chart({}), F, E, today);
    expect(d.points.map((p) => [p.value, p.n, p.ids.length])).toEqual([
      ['2026-01-01', 0.3, 2],
      ['2026-02-01', 0, 0],
      ['2026-03-01', 5, 1],
    ]);
    expect(d.undated).toEqual(['d']);
    expect(
      chartOf(chart({ measure: { op: 'avg', field: 'cost' } }), F, E, today).points[1]!.n,
    ).toBeNull();
  });

  it('stops at sixty spans and tells what came before (C4)', () => {
    const old = [...E, e('o', { cost: eur('9'), on: '2001-05-01' })];
    const d = chartOf(chart({}), F, old, today);
    expect(d.points).toHaveLength(60);
    expect(d.before).toEqual(['o']);
    expect(d.total.n).toBe(5.3);
  });

  it('compares with the span before, stopped at the same day (C5)', () => {
    const list = [
      e('1', { cost: eur('10'), on: '2026-02-15' }),
      e('2', { cost: eur('99'), on: '2026-02-16' }),
      e('3', { cost: eur('12'), on: '2026-03-15' }),
      e('4', { cost: eur('50'), on: '2026-03-16' }),
    ];
    const d = chartOf(chart({ form: 'figure' }), F, list, today);
    expect([d.total.n, d.previous!.n, d.previous!.to]).toEqual([12, 10, '2026-02-15']);
    // March 31 has no twin in February: its last day stands for it.
    const end = chartOf(chart({ form: 'figure' }), F, list, '2026-03-31');
    expect(end.previous).toMatchObject({ to: '2026-02-28', n: 109 });
    const p = chartOf(chart({ form: 'progress', target: 100 }), F, list, today);
    expect([p.total.n, p.target, p.pace]).toEqual([62, 100, 15 / 31]);
  });

  it('ranks bars and gathers the rest, an entry counted once', () => {
    const many = Array.from({ length: 20 }, (_, i) =>
      e(`n${i}`, { cost: eur(String(i + 1)), to: `t${i}` }),
    );
    const d = chartOf(chart({ form: 'bars', by: { field: 'to' } }), F, many, today);
    expect(d.points).toHaveLength(MAX_BARS);
    expect(d.points[0]!.n).toBe(20);
    expect(d.points.at(-1)).toMatchObject({ folded: 9, n: 45 });
    expect(d.points.reduce((s, p) => s + p.n!, 0)).toBe(d.total.n);
    const tags = chartOf(
      chart({ form: 'bars', by: { field: 'tags' }, measure: { op: 'count' } }),
      F,
      E,
      today,
    );
    expect(tags.total.n).toBe(4);
  });

  it('stacks series in their field’s order and shows every option', () => {
    const d = chartOf(chart({ split: 'state' }), F, E, today);
    expect(d.series.map((s) => s.value)).toEqual(['new', 'over']);
    expect(d.points[0]!.parts.map((p) => p.n)).toEqual([0.1, 0.2]);
    const options = chartOf(chart({ by: { field: 'state' } }), F, E, today);
    expect(options.points.map((p) => p.value)).toEqual(['new', 'going', 'over']);
    const many = Array.from({ length: 12 }, (_, i) =>
      e(`n${i}`, { cost: eur(String(i + 1)), on: '2026-03-01', to: `t${i}` }),
    );
    const folded = chartOf(chart({ split: 'to' }), F, many, today);
    expect(folded.series).toHaveLength(MAX_SERIES);
    expect(folded.points[0]!.parts.reduce((s, p) => s + p.n!, 0)).toBe(78);
  });

  it('covers twenty-six weeks of days, and never adds currencies (C4)', () => {
    const d = chartOf(chart({ form: 'days', measure: { op: 'count' } }), F, E, today);
    expect(d.span).toEqual({ from: '2025-09-15', to: '2026-03-15', step: 'day' });
    expect(d.points.map((p) => p.value)).toEqual(['2026-01-10', '2026-01-31', '2026-03-02']);
    const mixed = [...E, e('u', { cost: eur('1', 'USD'), on: '2026-03-01' })];
    expect(chartOf(chart({}), F, mixed, today).currencies).toEqual(['EUR', 'USD']);
  });

  it('refuses what the fields cannot give, naming the field (C9)', () => {
    const problem = (c: Partial<ChartSettings>) => {
      const p = chartProblem(F, chart(c));
      return p && `${p.code}:${p.field}`;
    };
    expect(problem({})).toBeNull();
    expect(problem({ measure: { op: 'sum', field: 'gone' } })).toBe('unknown_field:gone');
    expect(problem({ measure: { op: 'sum', field: 'state' } })).toBe('chart_measure:state');
    expect(problem({ form: 'line', by: { field: 'state' } })).toBe('chart_by:state');
    expect(problem({ split: 'tags' })).toBe('chart_split:tags');
    expect(problem({ split: 'state', measure: { op: 'avg', field: 'cost' } })).toBe(
      'chart_split:state',
    );
    expect(problem({ form: 'progress' })).toBe('chart_target:target');
  });

  it('starts every form these fields allow with a sound chart (C1)', () => {
    expect(chartForms(TYPE)).toHaveLength(6);
    for (const form of chartForms(TYPE)) {
      const c = { ...startingChart(TYPE, form)!, ...(form === 'progress' ? { target: 1 } : {}) };
      expect(chartProblem(F, c), form).toBeNull();
    }
    expect(chartForms({ id: TYPE.id, fields: [F[0]!] })).toEqual(['figure', 'progress']);
  });

  it('steps over months and puts round values on the axis', () => {
    expect(addSteps('2026-11-01', 'quarter', 1)).toBe('2027-02-01');
    expect(ticksOf(0, 87)).toEqual([0, 25, 50, 75, 100]);
    expect(ticksOf(-3, 4).includes(0)).toBe(true);
  });
});
