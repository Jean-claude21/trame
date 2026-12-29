import { createRequire } from 'node:module';
import type { FileDocument } from '@trame/contracts';
import { blocksOf, mathWords, type Run } from '@trame/render';
import { pictureOf } from './picture.ts';
import { tableOf, type Style } from './write.ts';

type Node = Record<string, unknown>;
interface Maker {
  setFonts(fonts: unknown): void;
  setUrlAccessPolicy(allow: () => boolean): void;
  setLocalAccessPolicy(allow: (path: string) => boolean): void;
  createPdf(definition: Node): { getBuffer(): Promise<Uint8Array> };
}

const load = createRequire(import.meta.url);
let ready: Maker | null = null;
/** Loaded at the first PDF only. Nothing is ever fetched, and only its own fonts are read. */
function maker(): Maker {
  if (!ready) {
    const fonts = load('pdfmake/fonts/Roboto.js') as Record<string, Record<string, string>>;
    // Signs the main font lacks (arrows, ∈, ∇…), from the font formulas are set in.
    const signs = load.resolve('katex/dist/fonts/KaTeX_Main-Regular.ttf');
    fonts.Signs = { normal: signs, bold: signs, italics: signs, bolditalics: signs };
    const own = new Set(Object.values(fonts).flatMap((f) => Object.values(f)));
    ready = load('pdfmake') as Maker;
    ready.setFonts(fonts);
    ready.setUrlAccessPolicy(() => false);
    ready.setLocalAccessPolicy((path) => own.has(path));
  }
  return ready;
}

/** Signs the font lacks, as the closest it has: never an empty box. */
const written = (text: string) =>
  text
    .replace(/\t/g, '    ')
    .replace(/➜/g, '→')
    .replace(/☑|✅|✓|✔/g, '[x]')
    .replace(/☐/g, '[ ]')
    .replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}/gu, '');
/** Text in pieces, the signs of the other font apart. */
const SIGNS = /([∓≡∼∝∇∀∃∈∉⊂∪∩∅→⇒←⇐⇔↔⋯]+)/;
const inked = (text: string): (string | Node)[] =>
  written(text)
    .split(SIGNS)

    .flatMap<string | Node>((t) => (!t ? [] : SIGNS.test(t) ? [{ text: t, font: 'Signs' }] : [t]));
const runs = (all: Run[]): Node[] =>
  all.map((r) => ({
    text: inked(r.math ? mathWords(r.text) : r.text),
    ...(r.bold ? { bold: true } : {}),
    ...(r.italic ? { italics: true } : {}),
    ...(r.strike ? { decoration: 'lineThrough' } : {}),
    ...(r.code ? { background: '#f1f1ef' } : {}),
    ...(r.link ? { link: r.link, color: '#3a40b8', decoration: 'underline' } : {}),
  }));

const LINE = '#d4d4d0';
/** What a page holds between its margins. */
const PAGE = { width: 495, height: 680 };
const table = (t: ReturnType<typeof tableOf>): Node => {
  // Many columns are written smaller rather than cut.
  const size = t.head.length > 10 ? 6 : t.head.length > 6 ? 7.5 : 9;
  return {
    margin: [0, 4, 0, 12],
    fontSize: size,
    table: {
      headerRows: 1,
      widths: t.head.map((_, i) => (t.right[i] ? 'auto' : '*')),
      body: [
        t.head.map((c, i) => ({
          text: runs(c),
          bold: true,
          fillColor: '#f1f1ef',
          alignment: t.right[i] ? 'right' : 'left',
        })),
        ...t.rows.map((r) =>
          r.map((c, i) => ({ text: runs(c), alignment: t.right[i] ? 'right' : 'left' })),
        ),
      ],
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0,
      hLineColor: () => LINE,
      paddingLeft: () => 6,
      paddingRight: () => 6,
      paddingTop: () => 4,
      paddingBottom: () => 4,
    },
  };
};

export async function writePdf(d: FileDocument, style: Style): Promise<Uint8Array> {
  const content: Node[] = [
    { text: written(d.title), fontSize: 20, bold: true, margin: [0, 0, 0, 12] },
  ];
  for (const b of blocksOf(d.body ?? '')) {
    if (b.kind === 'heading')
      content.push({
        text: runs(b.runs),
        bold: true,
        fontSize: [16, 13.5, 12, 11][Math.min(b.level, 4) - 1],
        margin: [0, 10, 0, 4],
        headlineLevel: b.level,
      });
    else if (b.kind === 'words')
      content.push({
        text: runs(b.runs),
        margin: [b.quote ? 14 : 0, 0, 0, 7],
        ...(b.quote ? { italics: true, color: '#5a5a56' } : {}),
      });
    else if (b.kind === 'item')
      content.push({
        columns: [
          { text: written(b.mark), width: /^\d|☐|☑/.test(b.mark) ? 20 : 11 },
          { text: runs(b.runs), width: '*' },
        ],
        margin: [4 + b.depth * 14, 0, 0, 3],
      });
    else if (b.kind === 'code') {
      const made = await pictureOf(b);
      if (made.svg) {
        const width = Math.min(PAGE.width, made.svg.width * 0.75);
        const height = (width * made.svg.height) / made.svg.width;
        // Taller than a page, it is made to hold in one.
        const fit = Math.min(1, PAGE.height / height);
        content.push({ svg: made.svg.svg.replace(/[→⇒➜]/g, '&gt;'), width: width * fit, margin: [0, 4, 0, 12] }); // prettier-ignore
      } else if (made.words !== b.text)
        content.push({ text: inked(made.words), alignment: 'center', margin: [0, 4, 0, 10] });
      else
        content.push({
          table: { widths: ['*'], body: [[{ text: inked(b.text), fontSize: 9, preserveLeadingSpaces: true }]] }, // prettier-ignore
          layout: { hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => '#f6f6f4' },
          margin: [0, 2, 0, 9],
        });
    } else if (b.kind === 'rule')
      content.push({
        canvas: [{ type: 'line', x1: 0, y1: 0, x2: 495, y2: 0, lineWidth: 0.5, lineColor: LINE }],
        margin: [0, 8, 0, 10],
      });
    else content.push(table(b));
  }
  const many = (d.sheets?.length ?? 0) > 1 || Boolean(d.body);
  for (const s of d.sheets ?? []) {
    if (many) content.push({ text: written(s.name), bold: true, fontSize: 13.5, margin: [0, 10, 0, 4], headlineLevel: 2 }); // prettier-ignore
    content.push(table(tableOf(s, style)));
  }
  const wide = (d.sheets ?? []).some((s) => s.columns.length > 6);
  return maker()
    .createPdf({
      pageSize: 'A4',
      pageOrientation: wide ? 'landscape' : 'portrait',
      pageMargins: [50, 50, 50, 50],
      info: { title: d.title },
      defaultStyle: { font: 'Roboto', fontSize: 10.5, lineHeight: 1.25 },
      content,
      footer: (page: number, pages: number) =>
        pages > 1
          ? { text: `${page} / ${pages}`, alignment: 'right', fontSize: 8, color: '#77776f', margin: [0, 18, 50, 0] } // prettier-ignore
          : null,
      // A title never stays alone at the foot of a page.
      pageBreakBefore: (
        node: { headlineLevel?: number },
        near: { getFollowingNodesOnPage(): unknown[] },
      ) =>
        // prettier-ignore
        Boolean(node.headlineLevel) && near.getFollowingNodesOnPage().length === 0,
    })
    .getBuffer();
}
