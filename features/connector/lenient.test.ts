import { describe, expect, it } from 'vitest';
import type { TableField } from '@trame/contracts';
import { lenientOps, lenientSummary, lenientWhat, lenientWhen, lenientWhere } from './lenient.ts';

const fields = [
  { key: 'kind', label: 'Rayon', kind: 'choice', options: ['Courses', 'Santé'] },
  { key: 'cost', label: 'Montant', kind: 'money' },
  { key: 'ok', label: 'Fait', kind: 'checkbox' },
] as unknown as TableField[];

describe('what an assistant meant (spec 051)', () => {
  it('reads a label, a choice said alone, a box said true', () => {
    expect(lenientWhere(fields, { field: 'Rayon', op: 'is', value: 'courses' })).toEqual({
      match: 'all',
      rules: [{ field: 'kind', op: 'any', value: ['Courses'] }],
    });
    expect(lenientWhere(fields, [{ field: 'ok', op: 'is', value: false }])).toEqual({
      match: 'all',
      rules: [{ field: 'ok', op: 'unchecked' }],
    });
  });
  it('reads moments said with seconds or alone', () => {
    expect(lenientWhen({ moments: ['2026-12-24 09:00', { at: '2026-12-24T14:00:00Z' }] })).toEqual({
      kind: 'moments',
      moments: [{ at: '2026-12-24T09:00' }, { at: '2026-12-24T14:00' }],
    });
    expect(lenientWhat({ text: 'x' })).toEqual({ kind: 'remind', text: 'x' });
  });
  it('reads an entry said by names, and never invents a collection', () => {
    const types = [{ id: 't1', name: 'Dépenses', aliases: ['Spending'], fields }];
    const op = { op: 'entry.create', type: 'dépenses', values: { Rayon: 'santé', cost: 3 } };
    expect(lenientOps(types, [op])).toEqual([
      { op: 'entry.create', type: 't1', values: { kind: 'Santé', cost: 3 } },
    ]);
    const unknown = { ...op, type: 'Autre' };
    expect(lenientOps(types, [unknown])).toEqual([unknown]);
  });
  it('turns a summary said backwards, and leaves the rest to be refused', () => {
    expect(lenientSummary(fields, { sum: 'Montant' })).toEqual({ cost: 'sum' });
    expect(lenientSummary(fields, { field: 'cost', op: 'avg' })).toEqual({ cost: 'avg' });
    expect(lenientSummary(fields, { cost: 'sum' })).toEqual({ cost: 'sum' });
    expect(lenientWhere(fields, { field: 'none', op: 'is', value: 1 })).toEqual({
      match: 'all',
      rules: [{ field: 'none', op: 'is', value: 1 }],
    });
  });
});
