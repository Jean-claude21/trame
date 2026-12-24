import { describe, expect, it } from 'vitest';
import { Visual, placeDiagram, structureLinks, tidyDiagram, wholeStructure } from './visual.ts';

const links = (...pairs: string[]) => pairs.map((p) => ({ from: p[0]!, to: p[1]! }));
const nodes = (all: string) => [...all].map((id) => ({ id }));

describe('what Trame shows while it talks (spec 049)', () => {
  it('puts each box after all that leads to it', () => {
    const at = Object.fromEntries(
      placeDiagram(nodes('dcba'), links('ab', 'bc', 'ac', 'cd')).map((n) => [n.id, n.rank]),
    );
    expect(at).toEqual({ a: 0, b: 1, c: 2, d: 3 });
  });
  it('keeps a loop finite: the way back moves nothing', () => {
    const at = placeDiagram(nodes('abc'), links('ab', 'bc', 'ca', 'aa'));
    expect(at.map((n) => n.rank)).toEqual([0, 1, 2]);
  });
  it('centres a rank and keeps children under their parent', () => {
    const at = placeDiagram(nodes('abxy'), links('ay', 'bx'));
    expect(at.find((n) => n.id === 'y')!.place).toBeLessThan(at.find((n) => n.id === 'x')!.place);
  });
  it('drops arrows to nowhere, forgives a wrong colour, refuses an unknown shape', () => {
    const d = Visual.parse({
      kind: 'diagram',
      nodes: [
        { id: 'a', label: 'A', tone: 'pink' },
        { id: 'a', label: 'A2' },
      ],
      links: [{ from: 'a', to: 'z' }],
    });
    expect(d.kind === 'diagram' && tidyDiagram(d)).toMatchObject({
      nodes: [{ label: 'A2' }],
      links: [],
    });
    expect(Visual.safeParse({ kind: 'html', body: '<b>' }).success).toBe(false);
  });
});

describe('a structure one can judge (spec 054)', () => {
  const draw = (fields: unknown[]) =>
    Visual.parse({ kind: 'structure', collections: [{ name: 'Parents', fields: [] }, { name: 'Enfants', fields }] }) as Extract<Visual, { kind: 'structure' }>; // prettier-ignore
  it('finds the collection a link means, and says what is missing', () => {
    const { drawn, missing } = wholeStructure(
      draw([
        { label: 'Parent', kind: 'link' },
        { label: 'Aîné', kind: 'link', to: 'parent' },
        { label: 'Autre', kind: 'link' },
        { label: 'État', kind: 'choice' },
      ]),
    );
    expect(drawn.collections[1]!.fields.map((f) => f.to)).toEqual([
      'Parents',
      'Parents',
      undefined,
      undefined,
    ]);
    expect(missing).toHaveLength(2);
    expect(structureLinks(drawn)).toHaveLength(2);
  });
  it('keeps a question answerable: a choice without options is a line to write', () => {
    expect(
      Visual.parse({ kind: 'question', fields: [{ key: 'a', label: 'A', kind: 'choice' }] }),
    ).toMatchObject({ fields: [{ kind: 'text' }] });
  });
});
