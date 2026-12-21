import { describe, expect, it } from 'vitest';
import { dateFormat, valueLine } from './domain.ts';

describe('what an assistant reads of the new kinds (spec 022)', () => {
  it('reads a yes or no as yes or no', () => {
    expect(valueLine({ kind: 'checkbox' } as never, true)).toBe('yes');
    expect(valueLine({ kind: 'checkbox' } as never, false)).toBe('no');
  });
  it('is told the shape of a date: a day, with an hour, with an end', () => {
    expect(dateFormat({ kind: 'date' })).toBe(', YYYY-MM-DD');
    expect(dateFormat({ kind: 'date', time: true })).toBe(', YYYY-MM-DDTHH:MM');
    expect(dateFormat({ kind: 'date', time: true, end: true })).toBe(
      ', YYYY-MM-DDTHH:MM or YYYY-MM-DDTHH:MM/YYYY-MM-DDTHH:MM',
    );
    expect(dateFormat({ kind: 'text' })).toBe('');
  });
});
