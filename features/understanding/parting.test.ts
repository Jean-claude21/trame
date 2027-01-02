import { describe, expect, it } from 'vitest';
import { partsIn } from './parting.ts';

describe('The lines of a receipt (spec 140)', () => {
  const reads = (parts: unknown) => partsIn(async () => ({ parts }), { id: 'a' }, 'BREAD 3.20');
  it('keeps what has a name and an amount, as it is', async () => {
    expect(
      await reads([
        { name: ' bread\n loaf ', size: '1', amount: 3.2 },
        { name: 'Discount', amount: -0.504 },
        { name: '', amount: 4 },
        { name: 'Eggs', amount: 'two' },
      ]),
    ).toEqual([
      { name: 'Bread loaf', size: '1', amount: 3.2 },
      { name: 'Discount', size: '', amount: -0.5 },
    ]);
  });
  it('gives nothing without words, nor without an answer', async () => {
    expect(await partsIn(async () => Promise.reject(new Error('asked')), { id: 'a' }, ' ')).toEqual([]); // prettier-ignore
    expect(await partsIn(async () => null, { id: 'a' }, 'x')).toEqual([]);
  });
});
