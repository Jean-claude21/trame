import { describe, expect, it } from 'vitest';
import { isBareTick, marksOf, tickValues, trackProblem, type TrackSettings } from './track.ts';
import type { TableEntry, TableField } from './table.ts';

const T: TrackSettings = {
  type: '6f4f1c2e-0000-4000-8000-000000000001',
  row: 'what',
  date: 'on',
  amount: 'n',
};
const LOG: TableField[] = [
  { key: 'title', label: 'Name', kind: 'text' },
  { key: 'what', label: 'What', kind: 'link' },
  { key: 'on', label: 'On', kind: 'date' },
  { key: 'n', label: 'N', kind: 'number' },
  { key: 'note', label: 'Note', kind: 'text' },
];
const STAGED: TableField[] = [
  ...LOG,
  { key: 'state', label: 'State', kind: 'choice', options: ['planned', 'over'] },
];
const e = (id: string, values: TableEntry['values']): TableEntry => ({ id, values });

describe('trackers (spec 043)', () => {
  it('gathers what was done on a day, numbers added (C4)', () => {
    const marks = marksOf(
      T,
      LOG,
      [
        e('1', { what: 'a', on: '2026-12-21', n: 0.1 }),
        e('2', { what: 'a', on: '2026-12-21T18:00', n: 0.2 }),
        e('3', { what: 'b', on: '2026-12-21' }),
        e('4', { what: 'a', on: '2026-12-01' }),
        e('5', { on: '2026-12-21' }),
      ],
      ['2026-12-21', '2026-12-22'],
    );
    expect(marks.get('a')!.get('2026-12-21')).toEqual({ done: ['1', '2'], open: [], amount: 0.3 });
    expect(marks.get('b')!.get('2026-12-21')!.amount).toBeNull();
    expect(marks.get('a')!.size).toBe(1);
  });

  it('shows what is planned without counting it (C5)', () => {
    const marks = marksOf(
      T,
      STAGED,
      [e('1', { what: 'a', on: '2026-12-21', state: 'planned' })],
      ['2026-12-21'],
    );
    expect(marks.get('a')!.get('2026-12-21')).toEqual({ done: [], open: ['1'], amount: null });
    expect(tickValues(T, STAGED, { value: 'a', title: 'A' }, '2026-12-21', 5)).toEqual({
      title: 'A',
      what: 'a',
      on: '2026-12-21',
      state: 'over',
      n: 5,
    });
  });

  it('takes back only a tick that says no more than itself (C3)', () => {
    const made = tickValues(T, LOG, { value: 'a', title: 'A' }, '2026-12-21', 5);
    expect(isBareTick(T, LOG, made, 'A')).toBe(true);
    expect(isBareTick(T, LOG, { ...made, note: 'Rain' }, 'A')).toBe(false);
    expect(isBareTick(T, LOG, { ...made, title: 'Long run' }, 'A')).toBe(false);
    expect(isBareTick(T, LOG, { ...made, note: 'Usual' }, 'A', { note: 'Usual' })).toBe(true);
  });

  it('refuses what the fields cannot give, naming the field (C9)', () => {
    const rows: TableField[] = [{ key: 'week', label: 'Week', kind: 'number' }];
    expect(trackProblem({ ...T, perWeek: 'week' }, LOG, rows)).toBeNull();
    expect(trackProblem({ ...T, row: 'note' }, LOG, rows)).toEqual({
      code: 'track_row',
      field: 'note',
    });
    expect(trackProblem({ ...T, date: 'gone' }, LOG, rows)?.code).toBe('unknown_field');
    expect(trackProblem({ ...T, amount: 'on' }, LOG, rows)?.code).toBe('track_amount');
    expect(trackProblem({ ...T, perWeek: 'week' }, LOG, undefined)?.code).toBe('unknown_field');
  });
});
