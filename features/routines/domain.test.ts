import { describe, expect, it } from 'vitest';
import { RoutineInput, RoutinePatch, deadlineDates, nextRun, wallClock } from './domain.ts';

describe('the routine clock (spec 014)', () => {
  it('wakes on the next whole hour of the person’s time zone', () => {
    const daily = { kind: 'daily', hour: 7 } as const;
    // 20 Dec 2026, 06:30 in Paris (UTC+1): today 07:00.
    expect(nextRun(daily, 'Europe/Paris', new Date('2026-12-20T05:30:00Z')).toISOString()).toBe(
      '2026-12-20T06:00:00.000Z',
    );
    // Exactly at 07:00 it has run: next is tomorrow.
    expect(nextRun(daily, 'Europe/Paris', new Date('2026-12-20T06:00:00Z')).toISOString()).toBe(
      '2026-12-21T06:00:00.000Z',
    );
    expect(nextRun(daily, 'Africa/Abidjan', new Date('2026-12-20T07:00:00Z')).toISOString()).toBe(
      '2026-12-21T07:00:00.000Z',
    );
  });

  it('keeps the wall clock across a change of offset', () => {
    // Paris moves to summer time on 28 Mar 2027: 07:00 is then 05:00 UTC.
    const daily = { kind: 'daily', hour: 7 } as const;
    expect(nextRun(daily, 'Europe/Paris', new Date('2027-03-27T07:00:00Z')).toISOString()).toBe(
      '2027-03-28T05:00:00.000Z',
    );
  });

  it('finds the right weekday', () => {
    // Sunday 20:00; 20 Dec 2026 is a Sunday.
    const weekly = { kind: 'weekly', day: 6, hour: 20 } as const;
    expect(nextRun(weekly, 'Europe/Paris', new Date('2026-12-14T10:00:00Z')).toISOString()).toBe(
      '2026-12-20T19:00:00.000Z',
    );
    expect(wallClock(new Date('2026-12-20T19:00:00Z'), 'Europe/Paris').hour).toBe(20);
  });

  it('looks ahead for deadlines and refuses what is not a routine', () => {
    const when = {
      kind: 'deadline' as const,
      type: '6f0c3c1e-0f60-4c43-8a7e-2d8b0f6b8a11',
      field: 'due',
      days: [30, 0, 30],
      hour: 9,
    };
    expect(deadlineDates(when, { year: 2026, month: 12, day: 20 })).toEqual([
      '2026-12-20',
      '2027-01-19',
    ]);
    expect(
      RoutineInput.safeParse({
        when: { kind: 'daily', hour: 7.5 },
        what: { kind: 'remind', text: 'x' },
        where: 'email',
      }).success,
    ).toBe(false);
    expect(
      RoutineInput.safeParse({
        when: { kind: 'daily', hour: 7 },
        what: { kind: 'remind', text: 'x' },
        where: 'email',
        timeZone: 'Mars/Olympus',
      }).success,
    ).toBe(false);
  });

  it('changes only what a patch names', () => {
    expect(RoutinePatch.parse({ paused: true })).toEqual({ paused: true });
    expect(RoutinePatch.parse({ what: { kind: 'remind', text: 'x' } })).toEqual({
      what: { kind: 'remind', text: 'x' },
    });
  });
});
