import { describe, expect, it } from 'vitest';
import {
  aloud,
  aloudParts,
  blocksOf,
  framed,
  mathWords,
  PAGE_COLOURS,
  picturesIn,
  PIECES,
  problemOf,
  type PageColours,
  placed,
  placedIn,
  placedOnce,
  plainSvg,
  problemsIn,
  safeSvg,
  unplaced,
  unsaid,
  unwritten,
  writtenDrawings,
} from './index.ts';

const kinds = (md: string) => blocksOf(md).map((b) => b.kind);

describe('Markdown read once for every surface (spec 056)', () => {
  it('says the line of every box, nested or quoted, whatever comes before', () => {
    const md =
      '# T\n\ntexte\nsuite\n\n- [ ] a\n  - [x] b\n\n    mot\n  - [ ] c\n- d\n\n> - [ ] e\n';
    const lines = md.split('\n');
    const boxes = blocksOf(md).filter((b) => b.kind === 'item' && b.checked !== undefined);
    expect(boxes).toHaveLength(4);
    for (const b of boxes) if (b.kind === 'item') expect(lines[b.line]).toContain(b.runs[0]!.text);
    expect(boxes.map((b) => b.depth)).toEqual([0, 1, 1, 0]);
  });
  it('keeps what people write: indents, dashes under a line, a break in a cell', () => {
    expect(kinds('    en retrait')).toEqual(['words']);
    expect(kinds('Titre\n---\nsuite')).toEqual(['words', 'rule', 'words']);
    const [t] = blocksOf('| A | Prix |\n|---|---|\n| x<br>y | 1 200,50 € |\n| z | 3 |');
    expect(t).toMatchObject({ kind: 'table', right: [false, true] });
    expect(t!.kind === 'table' && t!.rows[0]![0]!.map((r) => r.text).join('')).toBe('x\ny');
  });
  it('opens entries and safe addresses only, and runs nothing', () => {
    const id = '00000000-0000-4000-8000-000000000000';
    const [b] = blocksOf(`[a](trame:${id}) [b](javascript:x) https://a.b <script>x</script>`);
    expect(b!.kind === 'words' && b!.runs.filter((r) => r.entry || r.link)).toEqual([
      { text: 'a', entry: id },
      { text: 'https://a.b', link: 'https://a.b' },
    ]);
  });
  it('knows a fence that is still coming', () => {
    expect(blocksOf('```mermaid\na-->b')[0]).toMatchObject({ lang: 'mermaid', open: true });
    expect(blocksOf('```mermaid\na-->b\n```')[0]).toMatchObject({ open: false, text: 'a-->b' });
  });
  it('places a drawing where it was last made', () => {
    const text = `Un.${placed('a')}Deux.${placed('b')}Trois.${placed('a')}`;
    expect(placedIn(placedOnce(text))).toEqual(['b', 'a']);
    expect(unplaced(text)).toBe('Un.\n\nDeux.\n\nTrois.');
    expect(unplaced(text, (id) => `[${id}]`)).toContain('Deux.\n\n[b]\n\nTrois.');
  });
});

describe('formats an answer may hold (spec 057)', () => {
  const flow = 'flowchart LR\n  A["Un (1)"] -->|"dit"| B["Deux"]';
  it('draws a diagram without a browser, in light, in dark and for a page', async () => {
    for (const look of ['light', 'dark'] as const) {
      const made = await PIECES.mermaid!.svg!(flow, look);
      expect(made.svg).toContain('Un (1)');
      expect(safeSvg(made.svg)).toBe(true);
      const plain = plainSvg(made);
      expect(plain).not.toMatch(/var\(|color\(|filter=/);
    }
  });
  it('shows no quote around the words of any kind of diagram', async () => {
    const all = [
      'sequenceDiagram\n participant A as "Toi"\n participant B as "La banque"\n A->>B: "Demande"\n Note over A,B: "Vite"',
      'gantt\n dateFormat YYYY-MM-DD\n section "Avant"\n "Lire" :a1, 2026-01-01, 3d',
      'timeline\n title "Histoire"\n "1789" : "Prise" : "Droits"',
      'mindmap\n  root(("Voyage"))\n    "Budget"\n    "Vols"',
      'flowchart LR\n A["Toi (moi)"] -->|"dit"| B["Lui"]',
    ];
    for (const source of all) {
      const { svg } = await PIECES.mermaid!.svg!(source, 'light');
      const seen = [...svg.matchAll(/>([^<]+)</g)].map((m) => m[1]).join(' ');
      expect(seen, source).not.toMatch(/"|&quot;|&#34;/);
    }
  });

  it('says what is wrong in a piece, and where', async () => {
    const [bad] = await problemsIn(
      'x\n\n```mermaid\nflowchart LR\n A[truc (a)] --> \n```\n\n```js\n(\n```',
    );
    expect(bad).toMatchObject({ lang: 'mermaid' });
    expect(bad!.problem).toContain('line 2');
    expect(await problemsIn(`\`\`\`mermaid\n${flow}\n\`\`\`\n$$x^2$$`)).toEqual([]);
  });
  it('refuses a drawing that would fetch, open or run something', async () => {
    const hostile = ['flowchart LR\n A@{ img: "https://x.test/a.png", label: "x" }', 'flowchart LR\n A --> B\n click A "https://x.test"', 'flowchart LR\n A --> B\n style A fill:url(https://x.test/a)']; // prettier-ignore
    for (const source of hostile) {
      const made = await PIECES.mermaid!.svg!(source, 'light').catch(() => null);
      expect(made?.svg ?? '').not.toContain('x.test');
    }
    expect(safeSvg('<svg><image href="https://x"/></svg>')).toBe(false);
    expect(safeSvg('<svg><g onload="x"/></svg>')).toBe(false);
  });
  it('tells a formula from an amount', () => {
    const math = (md: string) => blocksOf(md).flatMap((b) => ('runs' in b ? b.runs.filter((r) => r.math).map((r) => r.text) : b.kind === 'code' ? [b.text] : [])); // prettier-ignore
    expect(math('Avec $E = mc^2$ et \\(a\\).')).toEqual(['E = mc^2', 'a']);
    expect(math('$$\n\\frac{a}{b}\n$$')).toEqual(['\\frac{a}{b}']);
    for (const amount of ['5 $ et 10 $', '$5 and $10', 'de 5$ à 10$', '$20'])
      expect(math(amount)).toEqual([]);
    expect(mathWords('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}')).toBe(
      'x = (-b ± √(b² - 4ac))/2a',
    );
  });
});

describe('a page in a closed frame (spec 058)', () => {
  const good =
    '<h2>Prêt</h2><p>A &amp; B</p><input id="r" type="range"><script>const r = document.getElementById("r"); r.oninput = () => trame.say("ok");</script>';
  it('takes a page that stands alone, and says why it refuses another', async () => {
    expect(await problemOf('page', good)).toBeNull();
    for (const [source, why] of [
      ['<script>const = 1</script>', 'token'],
      ['<script>fetch("/v1/spaces")</script>', 'network'],
      ['<script src="https://x.test/a.js"></script>', 'loads nothing'],
      ['<img src="https://x.test/a.png">', 'loads nothing'],
      ['<iframe srcdoc="x"></iframe>', 'iframe'],
      ['<script>localStorage.a = 1</script>', 'storage'],
    ] as const)
      expect(await problemOf('page', source)).toContain(why);
  });
  it('writes its rules before anything it holds, and its words where it cannot live', () => {
    const colours = Object.fromEntries(PAGE_COLOURS.map((c) => [c, '#000'])) as PageColours;
    const whole = framed(good, 'light', colours);
    expect(whole.indexOf("connect-src 'none'")).toBeLessThan(whole.indexOf('<script>'));
    expect(whole.indexOf('trame')).toBeLessThan(whole.indexOf('Prêt'));
    expect(PIECES.page!.words(good)).toBe('Prêt\nA & B');
  });
  it('is a drawing of the answer, as a diagram is', () => {
    expect(picturesIn(`x\n\n\`\`\`page\n${good}\n\`\`\``)).toMatchObject([
      { lang: 'page', text: good },
    ]);
  });
});

describe('what is heard (spec 082)', () => {
  it('says the words, never what is for the eyes', () => {
    const text = [
      '## Le mois',
      'Tu as dépensé **128 €**, voir [le détail](https://x.test/a) ou https://x.test/b',
      '- Courses',
      '- ',
      '- Sorties !',
      '| a | b |\n| - | - |\n| 1 | 2 |',
      '```mermaid\nflowchart TD\n a --> b\n```',
      '```drawing\nparts\n```',
      'Fin.',
    ].join('\n\n');
    expect(aloud(text)).toBe(
      'Le mois.\nTu as dépensé 128 €, voir le détail ou.\nCourses.\nSorties !\nFin.',
    );
    expect(aloud('```js\nlet a;\n```')).toBe('');
  });
  it('is cut between sentences, and loses nothing', () => {
    const text = `${'Une phrase assez courte. '.repeat(40)}${'x'.repeat(900)}`;
    const parts = aloudParts(text, 200);
    expect(parts.every((p) => p.length <= 200)).toBe(true);
    expect(parts[0]!.endsWith('.')).toBe(true);
    expect(parts.join('').replace(/\s/g, '')).toBe(aloud(text).replace(/\s/g, ''));
  });
  it('drops a notation said by mistake, whole or not finished', () => {
    expect(unsaid('Je regarde. {kind: "document", title: "Plan", a: {b: 1}} Voilà.')).toBe(
      'Je regarde. Voilà.',
    );
    expect(unsaid('Je regarde. delegate({"work": "le pl')).toBe('Je regarde.');
    expect(unsaid('Un ensemble {a, b} et 3 : 2.')).toBe('Un ensemble {a, b} et 3 : 2.');
  });
});

describe('a drawing written out instead of made (spec 082)', () => {
  it('finds what it holds, or its name, and leaves other blocks alone', () => {
    const chart = '```chart\n{"title":"D","points":[]}\n```';
    const named = '```json\n{"id":"d","visual":{"kind":"chart","title":"D"}}\n```';
    const mark = '```drawing\nmy-costs\n```';
    const code =
      '```json\n{"kind":"dog"}\n```\n```mermaid\nflowchart TD\n A-->B\n```\n```ts\nconst a = 1\n```';
    expect(writtenDrawings([chart, named, mark, code].join('\n\n'))).toEqual([
      { block: chart, visual: { title: 'D', points: [], kind: 'chart' } },
      { block: named, id: 'd', visual: { kind: 'chart', title: 'D' } },
      { block: mark, id: 'my-costs' },
    ]);
    expect(writtenDrawings('```chart\nnot json\n```')).toEqual([
      { block: '```chart\nnot json\n```' },
    ]);
    // While it comes, its notation is not seen; code is.
    expect(unwritten('Voici.\n\n```chart\n{"title":')).toBe('Voici.');
    expect(unwritten(code)).toBe(code);
  });
});
