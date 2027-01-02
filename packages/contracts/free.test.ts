import { describe, expect, it } from 'vitest';
import { freeMinutes, gapsOf } from './free.ts';

const at = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const busy = (...hours: [string, string][]) => hours.map(([f, t]) => ({ from: at(f), to: at(t) }));
const run = { id: 'run', title: 'Run 4 km' };

describe('the free time of a day (spec 137)', () => {
  it('H1, H3: free between two things, with one thing to do there', () => {
    const day = busy(['10:30', '11:30'], ['14:00', '15:00']);
    expect(gapsOf(day, at('10:40'), [run])).toEqual([
      { from: '11:30', to: '14:00', idea: { ...run, at: '12:00' } },
    ]);
    const two = gapsOf(day, at('10:40'), [run, { id: 'call', title: 'Call' }]);
    expect(two.map((g) => [g.from, g.to, g.idea?.id])).toEqual([
      ['11:30', '14:00', 'run'],
      ['15:00', null, 'call'],
    ]);
  });
  it('H2: nothing before now, under an hour, or over what has its hour', () => {
    const day = busy(
      ['09:00', '10:00'],
      ['10:45', '12:00'],
      ['11:00', '13:00'],
      ['15:00', '21:30'],
    );
    expect(gapsOf(day, at('08:30'), []).map((g) => [g.from, g.to])).toEqual([['13:00', '15:00']]);
    // From now, said at the next quarter; what is left of it is then too short.
    expect(gapsOf(day, at('13:20'), [])[0]!.from).toBe('13:30');
    expect(gapsOf(day, at('14:05'), [run])).toEqual([]);
    expect(gapsOf([], at('22:00'), [run])).toEqual([]);
    expect(gapsOf(busy(['23:00', '24:00']), at('20:30'), [run])).toEqual([]);
  });
  it('the end of the day is shown only when it has something to offer', () => {
    expect(gapsOf(busy(['10:00', '11:00']), at('10:00'), [])).toEqual([]);
    expect(gapsOf([], at('18:07'), [run])).toEqual([{ from: '18:15', to: null, idea: { ...run, at: '18:30' } }]); // prettier-ignore
    expect(freeMinutes(busy(['10:00', '20:30']), at('09:00'))).toBe(90);
  });
});
