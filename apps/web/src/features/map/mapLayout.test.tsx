import { describe, expect, it } from 'vitest';
import { layoutMap, NODE_H, NODE_W } from './mapLayout.ts';

const link = (from: string, to: string, key = to) => ({ from, to, key, label: key });

describe('the map layout (spec 031)', () => {
  // Made-up collections: m points to e, o, c, k; e points to c and k; o to k; one on its own.
  const types = ['m', 'e', 'o', 'c', 'k'].map((id) => ({ id, appId: 'app' }));
  const links = [
    link('m', 'e'),
    link('m', 'c'),
    link('m', 'k', 'k1'),
    link('m', 'k', 'k2'),
    link('m', 'o'),
    link('e', 'c'),
    link('e', 'k'),
    link('o', 'k'),
  ];
  const layout = layoutMap([{ id: 'app' }], [...types, { id: 'n', appId: null }], links);

  it('puts what points left of what is pointed to', () => {
    const x = (id: string) => layout.nodes.get(id)!.x;
    expect(x('m')).toBeLessThan(x('e'));
    expect(x('e')).toBeLessThan(x('c'));
    expect(x('o')).toBeLessThan(x('k'));
  });

  it('never lets two boxes overlap', () => {
    const boxes = [...layout.nodes.values()];
    for (const a of boxes)
      for (const b of boxes)
        if (a !== b)
          expect(Math.abs(a.x - b.x) >= NODE_W || Math.abs(a.y - b.y) >= NODE_H).toBe(true);
  });

  it('draws one edge per pair, carrying every link field between them', () => {
    expect(layout.edges).toHaveLength(7);
    expect(layout.edges.find((e) => e.from === 'm' && e.to === 'k')!.links).toHaveLength(2);
  });

  it('keeps collections on their own in a region of their own, after the apps', () => {
    expect(layout.regions.map((r) => r.app)).toEqual(['app', null]);
    const n = layout.nodes.get('n')!;
    const app = layout.regions[0]!;
    expect(n.x >= app.x + app.w || n.y >= app.y + app.h).toBe(true);
  });

  it('lays many small apps in rows that follow the screen, not one tall column', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: `a${i}` }));
    const wide = layoutMap(
      many,
      many.map((a) => ({ id: `t${a.id}`, appId: a.id })),
      [],
      1.6,
    );
    expect(wide.width / wide.height).toBeGreaterThan(0.8);
    const tall = layoutMap(
      many,
      many.map((a) => ({ id: `t${a.id}`, appId: a.id })),
      [],
      0.5,
    );
    expect(tall.height).toBeGreaterThan(wide.height);
  });

  it('survives a loop between collections', () => {
    const loop = layoutMap(
      [{ id: 'a' }],
      [
        { id: 'x', appId: 'a' },
        { id: 'y', appId: 'a' },
      ],
      [link('x', 'y'), link('y', 'x')],
    );
    expect(loop.nodes.size).toBe(2);
    expect(loop.edges).toHaveLength(2);
  });
});
