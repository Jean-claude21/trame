import { describe, expect, it } from 'vitest';
import { Field, fieldsProblem } from './domain.ts';

describe('rollups against the links of the space (spec 029)', () => {
  it('checks a rollup against the links of the space (C5)', () => {
    const parent = '00000000-0000-4000-8000-000000000001';
    const child = '00000000-0000-4000-8000-000000000002';
    const childFields = [
      Field.parse({ key: 'title', label: 'T', kind: 'text' }),
      Field.parse({ key: 'amount', label: 'A', kind: 'money' }),
      Field.parse({ key: 'note', label: 'N', kind: 'text' }),
      Field.parse({ key: 'parent', label: 'P', kind: 'link', target: parent }),
    ];
    const others = new Map([[child, childFields]]);
    const ids = new Set([parent, child]);
    const rollupOf = (from: object, of?: string) => [
      Field.parse({ key: 'title', label: 'T', kind: 'text' }),
      Field.parse({ key: 'sum', label: 'S', kind: 'rollup', from, op: 'sum', of }),
    ];
    expect(
      fieldsProblem(rollupOf({ type: child, link: 'parent' }, 'amount'), ids, others, parent),
    ).toBeNull();
    expect(
      fieldsProblem(rollupOf({ type: child, link: 'nope' }, 'amount'), ids, others, parent),
    ).toEqual({ code: 'rollup_link', key: 'sum' });
    expect(
      fieldsProblem(rollupOf({ type: child, link: 'parent' }, 'note'), ids, others, parent),
    ).toEqual({ code: 'rollup_of', key: 'sum' });
  });
});
