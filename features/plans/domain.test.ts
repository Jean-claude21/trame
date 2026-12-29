import { describe, expect, it } from 'vitest';
import { addMonths, extended, overMonth } from './domain.ts';

describe('periods and minutes', () => {
  const at = (s: string) => new Date(`${s}T10:00:00Z`);
  it('adds months without falling into the next one', () => {
    expect(addMonths(at('2027-01-31'), 1)).toEqual(at('2027-02-28'));
    expect(addMonths(at('2027-12-24'), 12)).toEqual(at('2028-12-24'));
  });
  it('starts a new period at the end of the one paid, or now', () => {
    expect(extended(at('2027-02-10'), 1, at('2027-02-01'))).toEqual(at('2027-03-10'));
    expect(extended(at('2027-01-10'), 1, at('2027-02-01'))).toEqual(at('2027-03-01'));
  });
  it('takes from the minutes bought only what goes over the month', () => {
    expect(overMonth(600, 100, 300)).toBe(0);
    expect(overMonth(600, 500, 300)).toBe(200);
    expect(overMonth(600, 900, 300)).toBe(300);
  });
});
