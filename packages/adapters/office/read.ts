import { unzipSync } from 'fflate';

/** What a file may weigh once opened: a small file can hide a huge one. */
const MAX_OPENED = 80_000_000;
const decoder = new TextDecoder();

function open(bytes: Uint8Array, wanted: RegExp): Map<string, string> {
  let total = 0;
  const parts = unzipSync(bytes, {
    filter: (f) => {
      if (!wanted.test(f.name)) return false;
      total += f.originalSize;
      if (total > MAX_OPENED) throw new Error('too large once opened');
      return true;
    },
  });
  return new Map(Object.entries(parts).map(([name, part]) => [name, decoder.decode(part)]));
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (xml: string) =>
  xml.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, code: string) => {
    if (!code.startsWith('#')) return NAMED[code] ?? all;
    const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
const attribute = (tag: string, name: string) => {
  const found = new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  return found === undefined ? undefined : plain(found);
};
/** The words of a stretch of a document: its texts, tabs and line breaks. */
const words = (xml: string, prefix: string) =>
  [
    ...xml.matchAll(
      new RegExp(`<${prefix}:t(?:\\s[^>]*)?>([^<]*)</${prefix}:t>|<${prefix}:(tab|br)\\b`, 'g'),
    ),
  ]
    .map((m) => (m[2] ? (m[2] === 'tab' ? '\t' : '\n') : plain(m[1]!)))
    .join('');

function readWord(bytes: Uint8Array): string {
  const body = open(bytes, /^word\/document\.xml$/).get('word/document.xml');
  if (!body) return '';
  const paragraphs = (xml: string) =>
    [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((p) => {
      const level = /<w:pStyle w:val="(?:Heading|Titre)(\d)"/.exec(p[0])?.[1];
      const text = words(p[0], 'w');
      if (!text.trim()) return '';
      return level ? `${'#'.repeat(Number(level))} ${text}` : /<w:numPr>/.test(p[0]) ? `- ${text}` : text; // prettier-ignore
    });
  return body
    .split(/(<w:tbl>[\s\S]*?<\/w:tbl>)/)
    .flatMap((part) =>
      part.startsWith('<w:tbl>')
        ? [...part.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map(
            (row) =>
              `| ${[...row[0].matchAll(/<w:tc[ >][\s\S]*?<\/w:tc>/g)]
                .map((c) => paragraphs(c[0]).filter(Boolean).join(' '))
                .join(' | ')} |`,
          )
        : paragraphs(part),
    )
    .join('\n');
}

/** A spreadsheet's day count as a date: its day 1 is 1900-01-01, with a leap day that never was. */
function dayOf(serial: number, from1904: boolean): string {
  const at = new Date(Math.round((serial - (from1904 ? 24107 : 25569)) * 86_400_000));
  if (Number.isNaN(at.getTime())) return String(serial);
  const iso = at.toISOString();
  return serial % 1 ? iso.slice(0, 16).replace('T', ' ') : iso.slice(0, 10);
}

function readSheets(bytes: Uint8Array): string {
  const parts = open(
    bytes,
    /^xl\/(workbook|styles|sharedStrings)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/,
  );
  const book = parts.get('xl/workbook.xml') ?? '';
  const styles = parts.get('xl/styles.xml') ?? '';
  const from1904 = /date1904="(1|true)"/.test(book);
  const shared = [
    ...(parts.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g),
  ].map((m) =>
    [...m[1]!.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)]
      .map((t) => plain(t[1]!))
      .join(''),
  );
  const formats = new Map(
    [...styles.matchAll(/<numFmt\s[^>]*>/g)].map((m) => [
      attribute(m[0], 'numFmtId'),
      attribute(m[0], 'formatCode') ?? '',
    ]),
  );
  const isDate = [
    ...(/<cellXfs[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] ?? '').matchAll(/<xf\s[^>]*>/g),
  ].map((m) => {
    const id = attribute(m[0], 'numFmtId') ?? '0';
    const own = formats.get(id);
    return own === undefined
      ? (Number(id) >= 14 && Number(id) <= 22) || (Number(id) >= 45 && Number(id) <= 47)
      : /[dmyhs]/i.test(own.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));
  });
  const targets = new Map(
    [...(parts.get('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\s[^>]*>/g)].map(
      (m) => [attribute(m[0], 'Id'), attribute(m[0], 'Target') ?? ''],
    ),
  );
  return [...book.matchAll(/<sheet\s[^>]*>/g)]
    .flatMap((m) => {
      const target = targets.get(attribute(m[0], 'r:id')) ?? '';
      const xml = parts.get(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
      if (!xml) return [];
      const rows = [...xml.matchAll(/<row[ >][\s\S]*?<\/row>/g)].map((row) => {
        const cells: string[] = [];
        for (const c of row[0].matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const tag = c[1] ?? '';
          const letters = /^[A-Z]+/.exec(attribute(tag, 'r') ?? '')?.[0];
          const at = letters
            ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1
            : cells.length;
          const type = attribute(tag, 't');
          const v = /<v[^>]*>([^<]*)<\/v>/.exec(c[2] ?? '')?.[1];
          const value =
            type === 'inlineStr'
              ? [...(c[2] ?? '').matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)]
                  .map((t) => plain(t[1]!))
                  .join('')
              : v === undefined
                ? ''
                : type === 's'
                  ? (shared[Number(v)] ?? '')
                  : type === 'b'
                    ? v === '1'
                      ? 'TRUE'
                      : 'FALSE'
                    : !type && isDate[Number(attribute(tag, 's') ?? 0)] && Number.isFinite(+v)
                      ? dayOf(Number(v), from1904)
                      : plain(v);
          if (at < 200) cells[at] = value.replace(/\s+/g, ' ');
        }
        return Array.from(cells, (x) => x ?? '');
      });
      const filled = rows.filter((r) => r.some(Boolean));
      return filled.length
        ? [
            `## ${attribute(m[0], 'name') ?? ''}\n${filled.map((r) => `| ${r.join(' | ')} |`).join('\n')}`,
          ]
        : [];
    })
    .join('\n\n');
}

const readSlides = (bytes: Uint8Array) =>
  [...open(bytes, /^ppt\/slides\/slide\d+\.xml$/)]
    .map(([name, xml]) => ({ n: Number(/(\d+)\.xml$/.exec(name)![1]), xml }))
    .sort((a, b) => a.n - b.n)
    .map(
      ({ n, xml }) =>
        `## ${n}\n${[...xml.matchAll(/<a:p[ >][\s\S]*?<\/a:p>/g)]
          .map((p) => words(p[0], 'a'))
          .filter((t) => t.trim())
          .join('\n')}`,
    )
    .join('\n\n');

/** The words of a Word, Excel or PowerPoint file; null when it is none of them. */
export function readOffice(bytes: Uint8Array, name: string, mime = ''): string | null {
  const is = (end: string, kind: string) =>
    new RegExp(`\\.${end}$`, 'i').test(name) || mime.includes(`officedocument.${kind}`);
  if (is('docx', 'wordprocessingml')) return readWord(bytes);
  if (is('xlsx', 'spreadsheetml')) return readSheets(bytes);
  if (is('pptx', 'presentationml')) return readSlides(bytes);
  return null;
}
