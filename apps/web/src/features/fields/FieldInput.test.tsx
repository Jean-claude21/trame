import { describe, expect, it } from 'vitest';
import type { Field } from '@/shared/data/shapes.ts';
import { defaultsOf, toPatch } from './FieldInput.tsx';

const amount = [{ key: 'p', label: 'P', kind: 'money', currency: 'EUR' }] as Field[];
const five = { amount: '5.00', currency: 'USD' };

describe('what a form sends', () => {
  it('leaves an untouched amount alone, and sends one it started with as it is (spec 037)', () => {
    expect(toPatch(amount, { p: five }, { p: five })).toEqual({});
    expect(toPatch(amount, { p: five }, {})).toEqual({ p: five });
    expect(toPatch(amount, { p: '6,50' }, { p: five })).toEqual({
      p: { amount: '6.50', currency: 'USD' },
    });
    expect(toPatch(amount, { p: '5' }, { p: five })).toEqual({});
  });
  it('starts a person field with whoever makes the entry', () => {
    const who = { key: 'w', label: 'W', kind: 'person', default: 'me' };
    expect(defaultsOf([{ ...who, multiple: false }] as Field[], 'id-1')).toEqual({ w: 'id-1' });
    expect(defaultsOf([{ ...who, multiple: true }] as Field[], 'id-1')).toEqual({ w: ['id-1'] });
  });
});
