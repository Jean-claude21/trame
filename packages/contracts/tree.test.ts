import { describe, expect, it } from 'vitest';
import { branchLines, canHold, treeLinks, treeOf, treeProblem, withHolders } from './tree.ts';

const e = (id: string, up?: string) => ({ id, values: up ? { up } : {} });
const shape = (list: ReturnType<typeof e>[]) =>
  branchLines(treeOf(list, 'up')).map((l) => '.'.repeat(l.depth) + l.branch.entry.id);

describe('tree (spec 045)', () => {
  it('puts each entry under the one that holds it, in the order given', () => {
    expect(shape([e('b', 'a'), e('a'), e('c', 'b'), e('d', 'a'), e('z')])).toEqual([
      'a',
      '.b',
      '..c',
      '.d',
      'z',
    ]);
  });
  it('starts a branch when the holder is gone', () => {
    expect(shape([e('b', 'gone'), e('c', 'b')])).toEqual(['b', '.c']);
  });
  it('cuts a loop and loses nothing', () => {
    expect(shape([e('a', 'a')])).toEqual(['a']);
    const loop = shape([e('a', 'b'), e('b', 'c'), e('c', 'a'), e('d', 'a')]);
    expect(loop.map((x) => x.replaceAll('.', '')).sort()).toEqual(['a', 'b', 'c', 'd']);
  });
  it('keeps the holders of what a filter keeps', () => {
    const all = [e('a'), e('b', 'a'), e('c', 'b'), e('d', 'a')];
    expect(withHolders([all[2]!], all, 'up').map((x) => x.id)).toEqual(['a', 'b', 'c']);
    const loop = [e('a', 'b'), e('b', 'a')];
    expect(withHolders([loop[0]!], loop, 'up')).toHaveLength(2);
  });
  it('never lets an entry be held by itself or by what it holds', () => {
    const all = [e('a'), e('b', 'a'), e('c', 'b')];
    expect(canHold(all, 'up', 'a', 'a')).toBe(false);
    expect(canHold(all, 'up', 'a', 'c')).toBe(false);
    expect(canHold(all, 'up', 'c', 'a')).toBe(true);
    expect(canHold([e('a', 'b'), e('b', 'a')], 'up', 'x', 'a')).toBe(true);
  });
  it('takes only a single link to the same collection', () => {
    const f = (key: string, more = {}) => ({ key, label: key, kind: 'link', target: 'T', ...more });
    const fields = [f('up'), f('many', { multiple: true }), f('out', { target: 'U' })];
    expect(treeLinks({ id: 'T', fields }).map((x) => x.key)).toEqual(['up']);
    const t = { type: 'T', link: 'many' };
    expect(treeProblem(t, { id: 'T', fields })?.code).toBe('tree_link');
    expect(treeProblem({ ...t, link: 'x' }, { id: 'T', fields })?.code).toBe('unknown_field');
    expect(treeProblem({ ...t, link: 'up' }, { id: 'T', fields })).toBeNull();
  });
});
