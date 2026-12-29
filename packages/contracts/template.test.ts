import { describe, expect, it } from 'vitest';
import { fillTemplate } from './template.ts';

const fields = [
  { key: 'title', kind: 'text' },
  { key: 'day', kind: 'date' },
  { key: 'n', kind: 'number' },
  { key: 'state', kind: 'choice' },
];
const fill = (values: Record<string, unknown>, locale = 'fr') =>
  fillTemplate(fields, values, { today: '2026-12-30', locale });

describe('a template filled for a day (spec 037, C3)', () => {
  it('counts dates from the day, over a month and a year', () => {
    expect(fill({ day: 'today' }).day).toBe('2026-12-30');
    expect(fill({ day: 'today+5' }).day).toBe('2027-01-04');
    expect(fill({ day: 'today-30' }).day).toBe('2026-11-30');
    expect(fill({ day: 'todayT09:00/today+1T10:30' }).day).toBe(
      '2026-12-30T09:00/2026-12-31T10:30',
    );
    expect(fill({ day: '2027-02-01' }).day).toBe('2027-02-01');
  });
  it('writes the month, the year and the date in the language of the person', () => {
    expect(fill({ title: 'A {mois} {année} {date}' }).title).toBe(
      'A décembre 2026 2026 30/12/2026',
    );
    expect(fill({ title: '{Month} {other}' }, 'en').title).toBe('December 2026 {other}');
  });
  it('leaves the other kinds and the word « today » in a text alone', () => {
    expect(fill({ n: 3, state: '{date}', title: 'today+1' })).toEqual({
      n: 3,
      state: '{date}',
      title: 'today+1',
    });
  });
});
