import { describe, expect, it } from 'vitest';
import { addDays, iso, moveValue, valueAt } from './time.ts';
import { keptBy } from './views.ts';
import type { Entry, Type } from './api.ts';

describe('moving and placing dates (spec 023)', () => {
  it('moves a value to another day and hour, keeping its length', () => {
    expect(moveValue('2026-12-23T18:30/2026-12-23T20:00', '2026-12-24', 9 * 60)).toBe(
      '2026-12-24T09:00/2026-12-24T10:30',
    );
    expect(moveValue('2026-12-23T18:30', '2026-12-26')).toBe('2026-12-26T18:30');
    expect(moveValue('2026-12-23/2026-12-25', '2026-12-30')).toBe('2026-12-30/2027-01-01');
    expect(moveValue('2026-12-23', '2026-12-24', 600)).toBe('2026-12-24');
  });
  it('starts a new value on a slot, as the field keeps it', () => {
    expect(valueAt({}, '2026-12-23', 600)).toBe('2026-12-23');
    expect(valueAt({ time: true }, '2026-12-23', 600)).toBe('2026-12-23T10:00');
    expect(valueAt({ time: true, end: true }, '2026-12-23', 23 * 60 + 30)).toBe(
      '2026-12-23T23:30/2026-12-24T00:30',
    );
  });
});

describe('what a view keeps (spec 023)', () => {
  const today = iso(new Date());
  const a: Type = {
    id: 'a',
    name: 'A',
    appId: null,
    description: '',
    rules: { sum: false, stages: false },
    fields: [
      { key: 'title', label: 'T', kind: 'text', long: false, unique: false },
      { key: 'on', label: 'Le', kind: 'date', deadline: false },
      { key: 'done', label: 'Fait', kind: 'checkbox' },
    ],
  } as unknown as Type;
  const b = { ...a, id: 'b', fields: a.fields.slice(0, 2) } as Type;
  const entry = (id: string, typeId: string, values: Record<string, unknown>) =>
    ({ id, typeId, values }) as unknown as Entry;
  const entries = [
    entry('1', 'a', { title: 'x', on: today, done: false }),
    entry('2', 'a', { title: 'y', on: addDays(today, -3), done: true }),
    entry('3', 'b', { title: 'z', on: addDays(today, 3) }),
  ];
  const ids = (kept: Entry[]) => kept.map((e) => e.id);
  it('keeps collections, unticked boxes and date windows, across collections', () => {
    expect(ids(keptBy(entries, [a, b], {}))).toEqual(['1', '2', '3']);
    expect(ids(keptBy(entries, [a, b], { types: ['b'] }))).toEqual(['3']);
    expect(ids(keptBy(entries, [a, b], { open: true }))).toEqual(['1']);
    expect(ids(keptBy(entries, [a, b], { when: 'today' }))).toEqual(['1']);
    expect(ids(keptBy(entries, [a, b], { when: 'week' }))).toEqual(['1', '3']);
    expect(ids(keptBy(entries, [a, b], { when: 'past' }))).toEqual(['2']);
  });
});
