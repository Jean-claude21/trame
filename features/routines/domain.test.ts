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

  it('wakes at the minute chosen, today if it is still to come (spec 025)', () => {
    const daily = { kind: 'daily', hour: 7, minute: 45 } as const;
    // 07:30 in Paris: 07:45 is still to come today.
    expect(nextRun(daily, 'Europe/Paris', new Date('2026-12-20T06:30:00Z')).toISOString()).toBe(
      '2026-12-20T06:45:00.000Z',
    );
    // 07:45 in Paris: it has run, next is tomorrow at 07:45.
    expect(nextRun(daily, 'Europe/Paris', new Date('2026-12-20T06:45:00Z')).toISOString()).toBe(
      '2026-12-21T06:45:00.000Z',
    );
    // Kathmandu is UTC+5:45: the wall clock holds there too.
    expect(
      nextRun(
        { kind: 'daily', hour: 0, minute: 5 },
        'Asia/Kathmandu',
        new Date('2026-12-20T00:00:00Z'),
      ).toISOString(),
    ).toBe('2026-12-20T18:20:00.000Z');
  });

  it('keeps the wall clock across a change of offset', () => {
    // Paris moves to summer time on 28 Mar 2027: 07:00 is then 05:00 UTC.
    const daily = { kind: 'daily', hour: 7 } as const;
    expect(nextRun(daily, 'Europe/Paris', new Date('2027-03-27T07:00:00Z')).toISOString()).toBe(
      '2027-03-28T05:00:00.000Z',
    );
  });

  it('wakes on a day of the month, the last one of a shorter month (spec 037)', () => {
    const next = (when: object, from: string) =>
      nextRun(
        { kind: 'monthly', hour: 8, ...when } as Parameters<typeof nextRun>[0],
        'Europe/Paris',
        new Date(from),
      ).toISOString();
    expect(next({ day: 31 }, '2027-01-31T08:00:00Z')).toBe('2027-02-28T07:00:00.000Z');
    expect(next({ day: 31 }, '2027-02-28T08:00:00Z')).toBe('2027-03-31T06:00:00.000Z');
    expect(next({ day: 31 }, '2028-02-01T08:00:00Z')).toBe('2028-02-29T07:00:00.000Z');
    expect(next({ day: 5, months: [3, 9] }, '2027-03-05T09:00:00Z')).toBe(
      '2027-09-05T06:00:00.000Z',
    );
    // Once a year: just after it ran, the next one is a year away.
    expect(next({ day: 1, months: [1] }, '2027-01-01T07:00:00Z')).toBe('2028-01-01T07:00:00.000Z');
    expect(
      RoutineInput.safeParse({
        when: { kind: 'monthly', day: 32, hour: 8 },
        what: { kind: 'remind', text: 'x' },
        where: 'email',
      }).success,
    ).toBe(false);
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

  it('E4: wakes at each of its hours, in order, and never twice at the same (spec 083)', () => {
    const when = {
      kind: 'daily',
      hour: 13,
      more: [{ hour: 18, minute: 30 }, { hour: 8 }, { hour: 13 }],
    } as const;
    const seen = [new Date('2026-12-20T00:00:00Z')];
    for (let i = 0; i < 4; i++) seen.push(nextRun(when as never, 'UTC', seen.at(-1)!));
    expect(seen.slice(1).map((d) => d.toISOString().slice(0, 16))).toEqual([
      '2026-12-20T08:00',
      '2026-12-20T13:00',
      '2026-12-20T18:30',
      '2026-12-21T08:00',
    ]);
    const routine = (more: object[]) =>
      RoutineInput.safeParse({
        when: { kind: 'daily', hour: 8, more },
        what: { kind: 'ideas' },
        where: 'device',
        timeZone: 'UTC',
      }).success;
    expect(routine([{ hour: 12 }])).toBe(true);
    expect(routine(Array.from({ length: 6 }, (_, hour) => ({ hour })))).toBe(false);
    expect(routine([{ hour: 24 }])).toBe(false);
  });
});
