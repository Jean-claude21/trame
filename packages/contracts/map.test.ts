import { describe, expect, it } from 'vitest';
import { mapFindings, mapLinks, type MapInput } from './map.ts';

const t = (id: string, appId: string | null, fields: MapInput['types'][number]['fields']) => ({
  id,
  name: id,
  appId,
  fields: [{ key: 'title', label: 'Name', kind: 'text' }, ...fields],
});

// Made-up collections: a hub `h` that three others point to, one with amounts, one on its own.
const base: MapInput = {
  apps: [{ id: 'app', name: 'App' }],
  types: [
    t('h', 'app', []),
    t('a', 'app', [
      { key: 'h', label: 'To h', kind: 'link', target: 'h' },
      { key: 'amount', label: 'Amount', kind: 'money' },
    ]),
    t('b', 'app', [
      { key: 'h', label: 'To h', kind: 'link', target: 'h' },
      { key: 'due', label: 'Due', kind: 'date', deadline: true },
    ]),
    t('solo', null, [{ key: 'h', label: 'To h', kind: 'link', target: 'h' }]),
  ],
  counts: { h: 2 },
  routines: [],
  skills: 0,
};

describe('the map of a space (spec 031)', () => {
  it('lists every link field', () => {
    expect(mapLinks(base)).toEqual([
      { from: 'a', to: 'h', key: 'h', label: 'To h' },
      { from: 'b', to: 'h', key: 'h', label: 'To h' },
      { from: 'solo', to: 'h', key: 'h', label: 'To h' },
    ]);
  });

  it('finds what is worth a look, from rules over kinds alone', () => {
    const codes = mapFindings(base).map((f) => f.code);
    expect(codes).toEqual(['belongs', 'rollup', 'deadline', 'hub', 'empty', 'idle']);
    expect(mapFindings(base)).toContainEqual({ code: 'belongs', types: ['solo'], app: 'app' });
    expect(mapFindings(base)).toContainEqual({
      code: 'rollup',
      types: ['h', 'a'],
      link: 'h',
      of: 'amount',
    });
    expect(mapFindings(base)).toContainEqual({ code: 'empty', types: ['a', 'b', 'solo'] });
  });

  it('stops saying a point once the structure answers it', () => {
    const answered: MapInput = {
      ...base,
      types: base.types.map((x) =>
        x.id === 'h'
          ? {
              ...x,
              fields: [
                ...x.fields,
                { key: 's', label: 'Sum', kind: 'rollup', from: { type: 'a', link: 'h' } },
              ],
            }
          : x.id === 'solo'
            ? { ...x, appId: 'app' }
            : x,
      ),
      routines: [{ paused: false, when: { kind: 'deadline', type: 'b', field: 'due' } }],
      counts: { h: 1, a: 1, b: 1, solo: 1 },
    };
    expect(mapFindings(answered).map((f) => f.code)).toEqual(['hub']);
  });
});
