import { strToU8, zipSync } from 'fflate';
import {
  columnDecimals,
  sheetName,
  type FileDocument,
  type FileFormat,
  type FileSheet,
} from '@trame/contracts';
import { blocksOf, mathWords, type Block, type Run } from '@trame/render';
import { pictureOf, pngOf } from './picture.ts';

export type Cell = FileSheet['rows'][number][number];
export interface Written {
  bytes: Uint8Array;
  mime: string;
}
export interface Style {
  /** The person's language: decimal mark, dates, words for a box. */
  french: boolean;
}

export const MIME: Record<FileFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  md: 'text/markdown',
};

/** Text as XML takes it: what it cannot hold is left out. */
export const xml = (text: string) =>
  text
    .replace(/\p{Cc}|\p{Cs}|\uFFFE|\uFFFF/gu, (c) => (/[\t\n\r]/.test(c) ? c : ''))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const zip = (files: Record<string, string | Uint8Array>) =>
  zipSync(
    Object.fromEntries(
      Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(HEAD + v) : v]),
    ),
  );

const DAY = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d).*)?$/;
/** A date as a spreadsheet counts it, or null when this is not one it can hold. */
function serial(value: Cell): { n: number; time: boolean } | null {
  const m = typeof value === 'string' ? DAY.exec(value) : null;
  if (!m || Number(m[1]) < 1901) return null;
  const at = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0));
  if (new Date(at).getUTCDate() !== +m[3]!) return null;
  return { n: at / 86_400_000 + 25_569, time: m[4] !== undefined };
}

/** A cell in words, as a person of this language reads it. */
export function shownCell(value: Cell, { french }: Style, decimals?: number): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return french ? (value ? 'oui' : 'non') : value ? 'yes' : 'no';
  // The narrow space of French thousands is missing from many fonts.
  if (typeof value === 'number')
    return value
      .toLocaleString(french ? 'fr-FR' : 'en-GB', {
        minimumFractionDigits: decimals ?? 0,
        maximumFractionDigits: 6,
      })
      .replace(/\u202f/g, '\u00a0');
  const m = DAY.exec(value);
  return m && french ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` ${m[4]}:${m[5]}` : ''}` : value;
}

/** Whether a column holds numbers: they line up on the right. */
export const isNumbers = (rows: Cell[][], i: number) =>
  rows.some((r) => typeof r[i] === 'number') &&
  rows.every((r) => r[i] === null || r[i] === undefined || r[i] === '' || typeof r[i] === 'number');

const letter = (i: number): string =>
  (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

export function writeSheets(sheets: FileSheet[]): Uint8Array {
  const taken = new Set<string>();
  const names = sheets.map((s) => {
    let name = sheetName(s.name);
    for (let n = 2; taken.has(name.toLowerCase()); n++)
      name = `${sheetName(s.name).slice(0, 27)} ${n}`;
    taken.add(name.toLowerCase());
    return name;
  });
  const cell = (value: Cell, at: string, style = 0, decimals = 0): string => {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'number')
      return Number.isFinite(value)
        ? `<c r="${at}" s="${decimals ? 4 : 0}"><v>${value}</v></c>`
        : '';
    if (typeof value === 'boolean') return `<c r="${at}" t="b"><v>${value ? 1 : 0}</v></c>`;
    const day = style ? null : serial(value);
    if (day) return `<c r="${at}" s="${day.time ? 3 : 2}"><v>${day.n}</v></c>`;
    // Written as words, never as a formula: a value from outside cannot run.
    return `<c r="${at}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xml(value.slice(0, 32_000))}</t></is></c>`;
  };
  const files: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    // 0 plain, 1 the head, 2 a day, 3 a day and its hour, 4 a number with decimals.
    'xl/styles.xml': `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F1EF"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="22" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
  };
  sheets.forEach((s, i) => {
    const width = Math.max(1, s.columns.length, ...s.rows.map((r) => r.length));
    const long = Array.from({ length: width }, (_, c) =>
      Math.min(
        60,
        Math.max(
          8,
          (s.columns[c] ?? '').length,
          ...s.rows.slice(0, 200).map((r) => String(r[c] ?? '').length),
        ) + 2,
      ),
    );
    const decimals = long.map((_, c) => columnDecimals(s.rows, c));
    const rows = [
      `<row r="1">${s.columns.map((c, k) => cell(c, `${letter(k)}1`, 1)).join('')}</row>`,
      ...s.rows.map(
        (r, n) =>
          `<row r="${n + 2}">${r.map((v, k) => cell(v, `${letter(k)}${n + 2}`, 0, decimals[k])).join('')}</row>`,
      ),
    ];
    files[`xl/worksheets/sheet${i + 1}.xml`] =
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${long.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${s.rows.length ? `<autoFilter ref="A1:${letter(width - 1)}${s.rows.length + 1}"/>` : ''}</worksheet>`;
  });
  return zip(files);
}

export function writeCsv(sheet: FileSheet, { french }: Style): Uint8Array {
  const separator = french ? ';' : ',';
  const line = (cells: Cell[]) =>
    cells
      .map((v) => {
        if (typeof v === 'number') return french ? String(v).replace('.', ',') : String(v);
        const text = typeof v === 'string' ? v : shownCell(v, { french });
        // Text a spreadsheet would run as a formula stays text.
        const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
        return /["\r\n]/.test(safe) || safe.includes(separator)
          ? `"${safe.replaceAll('"', '""')}"`
          : safe;
      })
      .join(separator);
  // The mark at the start tells a spreadsheet the file is UTF-8, accents included.
  return strToU8(`\uFEFF${[sheet.columns, ...sheet.rows].map(line).join('\r\n')}\r\n`);
}

/** The words of a sheet as a table of a document. */
export const tableOf = (s: FileSheet, style: Style) => {
  const width = Math.max(s.columns.length, ...s.rows.map((r) => r.length));
  const at = Array.from({ length: width }, (_, i) => i);
  const decimals = at.map((i) => columnDecimals(s.rows, i));
  return {
    head: at.map((i): Run[] => [{ text: s.columns[i] ?? '' }]),
    rows: s.rows.map((r) =>
      at.map((i): Run[] => [{ text: shownCell(r[i] ?? null, style, decimals[i]) }]),
    ),
    right: at.map((i) => isNumbers(s.rows, i)),
  };
};

/** A page's width between its margins, as Word counts a picture. */
const PAGE = 6_120_000;
const PIXEL = 9525;

export async function writeWord(d: FileDocument, style: Style): Promise<Uint8Array> {
  const links: string[] = [];
  const pictures: Uint8Array[] = [];
  const picture = (png: Uint8Array, width: number, height: number, says: string) => {
    const n = pictures.push(png);
    const cx = Math.round(Math.min(PAGE, width * PIXEL));
    const size = `cx="${cx}" cy="${Math.round((cx * height) / width)}"`;
    return `<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent ${size}/><wp:docPr id="${n}" name="${n}" descr="${xml(says.replace(/\s+/g, ' ').slice(0, 1000))}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="picture${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };
  const run = (r: Run, bold = false) => {
    const look = `${r.bold || bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}${r.strike ? '<w:strike/>' : ''}${r.link ? '<w:color w:val="3A40B8"/><w:u w:val="single"/>' : ''}${r.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' : ''}`;
    const text = (r.math ? mathWords(r.text) : r.text)
      .split('\n')
      .map((t) => `<w:t xml:space="preserve">${xml(t)}</w:t>`)
      .join('<w:br/>');
    const made = `<w:r>${look ? `<w:rPr>${look}</w:rPr>` : ''}${text}</w:r>`;
    if (!r.link) return made;
    links.push(r.link);
    return `<w:hyperlink r:id="link${links.length}">${made}</w:hyperlink>`;
  };
  const p = (runs: Run[], props = '', bold = false) =>
    `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${runs.map((r) => run(r, bold)).join('')}</w:p>`;
  const table = (t: ReturnType<typeof tableOf>) => {
    const row = (cells: Run[][], head: boolean) =>
      `<w:tr>${head ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells
        .map(
          (c, i) =>
            `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F1EF"/>' : ''}</w:tcPr>${p(c, `<w:spacing w:before="40" w:after="40"/>${t.right[i] ? '<w:jc w:val="right"/>' : ''}`, head)}</w:tc>`,
        )
        .join('')}</w:tr>`;
    const side = (s: string) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="D4D4D0"/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(side).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${t.head.map(() => '<w:gridCol/>').join('')}</w:tblGrid>${row(t.head, true)}${t.rows.map((r) => row(r, false)).join('')}</w:tbl><w:p/>`;
  };
  const blocks: string[] = [];
  for (const b of blocksOf(d.body ?? '')) blocks.push(await block(b));
  async function block(b: Block): Promise<string> {
    switch (b.kind) {
      case 'heading':
        return p(b.runs, `<w:pStyle w:val="Heading${Math.min(b.level, 4)}"/>`);
      case 'words':
        return p(b.runs, b.quote ? '<w:pStyle w:val="Quote"/>' : '');
      case 'item': {
        const left = 360 * (b.depth + 1);
        return p(
          [{ text: b.mark }, { text: '\t' }, ...b.runs],
          `<w:tabs><w:tab w:val="left" w:pos="${left}"/></w:tabs><w:spacing w:after="60"/><w:ind w:left="${left}" w:hanging="360"/>`,
        ).replace('<w:t xml:space="preserve">\t</w:t>', '<w:tab/>');
      }
      case 'code': {
        const made = await pictureOf(b);
        if (made.svg)
          return picture(await pngOf(made.svg), made.svg.width, made.svg.height, b.text);
        if (made.words !== b.text) return p([{ text: made.words }], '<w:jc w:val="center"/>');
        return p([{ text: b.text, code: true }], '<w:shd w:val="clear" w:color="auto" w:fill="F6F6F4"/>'); // prettier-ignore
      }
      case 'rule':
        return p([], '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="D4D4D0"/></w:pBdr>'); // prettier-ignore
      case 'table':
        return table(b);
    }
  }
  for (const s of d.sheets ?? [])
    blocks.push(p([{ text: s.name }], '<w:pStyle w:val="Heading2"/>'), table(tableOf(s, style)));
  const heading = (n: number, size: number) =>
    `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${n === 1 ? 320 : 240}" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  const NS =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  return zip({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/document.xml': `<w:document ${NS}><w:body>${p([{ text: d.title }], '<w:pStyle w:val="Title"/>')}${blocks.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="${style.french ? 'fr-FR' : 'en-GB'}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="200"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>${heading(1, 30)}${heading(2, 26)}${heading(3, 23)}${heading(4, 22)}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="360"/></w:pPr><w:rPr><w:i/><w:color w:val="5A5A56"/></w:rPr></w:style></w:styles>`,
    'word/_rels/document.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="styles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${links.map((l, i) => `<Relationship Id="link${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(l)}" TargetMode="External"/>`).join('')}${pictures.map((_, i) => `<Relationship Id="picture${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${i + 1}.png"/>`).join('')}</Relationships>`,
    ...Object.fromEntries(pictures.map((png, i) => [`word/media/${i + 1}.png`, png])),
  });
}
