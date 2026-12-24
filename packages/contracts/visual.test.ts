import { describe, expect, it } from 'vitest';
import { loneFence, Visual, placeDiagram, structureLinks, wholeStructure } from './visual.ts';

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
  it('reads what was drawn before as Markdown, nothing lost (spec 057)', () => {
    const was = (d: object) => {
      const now = Visual.parse(d);
      return now.kind === 'document' ? now.body! : '';
    };
    const drawn = was({
      kind: 'diagram',
      nodes: [
        { id: 'a b', label: 'A "x"', detail: 'dit (tout)', tone: 'blue' },
        { id: 'b', label: 'B' },
      ],
      links: [
        { from: 'a b', to: 'b', label: 'vers' },
        { from: 'a b', to: 'z' },
      ],
    });
    expect(drawn).toContain('n0["A ”x”<br/>dit (tout)"]');
    expect(drawn).toContain('n0 -->|"vers"| n1');
    expect(drawn.match(/-->/g)).toHaveLength(1);
    expect(was({ kind: 'table', columns: ['A', 'B'], rows: [['1|2', 'x']] })).toContain(
      '| 1\\|2 | x |',
    );
    expect(was({ kind: 'steps', steps: [{ label: 'Un', detail: 'd', state: 'done' }] })).toBe(
      '1. **Un** ✓\n   d',
    );
    expect(
      was({ kind: 'options', options: [{ label: 'O', good: ['g'], bad: ['b'], chosen: true }] }),
    ).toContain('### O ✓\n- **+** g\n- **−** b');
    expect(was({ kind: 'figures', figures: [{ label: 'km', value: '12', detail: 'hier' }] })).toBe(
      '- **12** km : hier',
    );
    expect(was({ kind: 'text', title: 'T', body: 'mots' })).toBe('mots');
    expect(loneFence(Visual.parse({ kind: 'document', body: drawn }))).toBe('mermaid');
    expect(loneFence(Visual.parse({ kind: 'document', body: `x\n${drawn}` }))).toBe(null);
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
