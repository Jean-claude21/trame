import { describe, expect, it } from 'vitest';
import {
  barEdges,
  barOf,
  barPlace,
  daysIn,
  feedFields,
  moveBar,
  spanDates,
  spanProblem,
  timelineRange,
} from './flow.ts';

const f = (key: string, kind: string, more = {}) => ({ key, label: key, kind, ...more });
const TWO = [f('title', 'text'), f('due', 'date', { deadline: true }), f('on', 'date')];
const ONE = [f('title', 'text'), f('when', 'date', { end: true, time: true })];

describe('feed (spec 044)', () => {
  it('reads the long text, the address and the picture', () => {
    const got = feedFields([
      f('title', 'text', { long: true }),
      f('note', 'text'),
      f('from', 'text', { format: 'url' }),
      f('body', 'text', { long: true }),
      f('pics', 'file'),
    ]);
    expect([got.text?.key, got.link?.key, got.image?.key]).toEqual(['body', 'from', 'pics']);
  });
});

describe('timeline (spec 044)', () => {
  it('finds the dates, and forgets a choice whose field is gone', () => {
    expect(spanDates(TWO)).toEqual({ start: 'on', end: 'due' });
    expect(spanDates(TWO, { start: 'due' })).toEqual({ start: 'due' });
    expect(spanDates(TWO, { start: 'gone' })).toEqual({ start: 'on', end: 'due' });
    expect(spanDates(ONE)).toEqual({ start: 'when' });
    expect(spanDates([f('title', 'text')])).toBeNull();
    expect(spanProblem(TWO, { start: 'title' })).toEqual({ code: 'span_date', field: 'title' });
    expect(spanProblem(TWO, { start: 'x' })?.code).toBe('unknown_field');
  });
  const two = { start: 'on', end: 'due' };
  it('covers from the start to the end, a lone date its day', () => {
    expect(barOf({ on: '2026-03-02', due: '2026-03-09' }, two)).toEqual({
      from: '2026-03-02',
      to: '2026-03-09',
    });
    expect(barOf({ due: '2026-03-09' }, two)).toEqual({ from: '2026-03-09', to: '2026-03-09' });
    expect(barOf({ on: '2026-03-09', due: '2026-03-02' }, two)?.to).toBe('2026-03-09');
    expect(barOf({ when: '2026-03-02T09:00/2026-03-04T10:00' }, { start: 'when' })).toEqual({
      from: '2026-03-02',
      to: '2026-03-04',
    });
    expect(barOf({}, two)).toBeNull();
  });
  it('moves whole or by an end, keeps the hours, never crosses', () => {
    const v = { on: '2026-03-30', due: '2026-04-02' };
    expect(moveBar(v, two, 'all', 3)).toEqual({ on: '2026-04-02', due: '2026-04-05' });
    expect(moveBar(v, two, 'end', -9)).toEqual({ due: '2026-03-30' });
    expect(moveBar(v, two, 'start', 9)).toEqual({ on: '2026-04-02' });
    expect(moveBar({ on: '2026-03-30' }, two, 'end', 2)).toEqual({ due: '2026-04-01' });
    expect(moveBar(v, two, 'all', 0)).toBeNull();
    const w = { when: '2026-03-02T09:00/2026-03-04T10:00' };
    const one = { start: 'when' };
    expect(moveBar(w, one, 'all', 1)).toEqual({ when: '2026-03-03T09:00/2026-03-05T10:00' });
    expect(moveBar(w, one, 'end', 1)).toEqual({ when: '2026-03-02T09:00/2026-03-05T10:00' });
    expect(moveBar({ when: '2026-03-02' }, one, 'end', 2)).toEqual({
      when: '2026-03-02/2026-03-04',
    });
    expect(moveBar({ when: '2026-03-02/2026-03-04' }, one, 'end', -9)).toEqual({
      when: '2026-03-02',
    });
    expect(barEdges(w, one, ONE)).toEqual({ start: true, end: true });
    expect(barEdges({ on: '2026-03-30' }, two, TWO)).toEqual({ start: false, end: true });
  });
  it('shows a month, three months or the year, and cuts what goes past', () => {
    expect(timelineRange('2026-12-22', 'month')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(timelineRange('2026-12-22', 'quarter')).toEqual({
      from: '2026-12-01',
      to: '2027-02-28',
    });
    expect(daysIn(timelineRange('2028-02-10', 'year'))).toBe(366);
    const dec = { from: '2026-12-01', to: '2026-12-31' };
    expect(barPlace({ from: '2026-11-20', to: '2026-12-01' }, dec)).toEqual({
      left: 0,
      width: 1 / 31,
    });
    expect(barPlace({ from: '2027-01-01', to: '2027-01-02' }, dec)).toBeNull();
  });
});
