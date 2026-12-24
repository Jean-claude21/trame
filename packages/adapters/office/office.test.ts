import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { extractText, getDocumentProxy } from 'unpdf';
import type { FileDocument } from '@trame/contracts';
import { readOffice, writeOffice } from './index.ts';

const words: FileDocument = {
  kind: 'document',
  title: 'Compte rendu d’été',
  body: '## Décisions\n\nTexte **fort**, *penché* et [lien](https://exemple.test/a?b=1&c=2).\n\n1. Premier\n2. Deuxième\n   - dedans\n\n- [x] fait\n\n> cité\n\n| Nom | Prix |\n|---|--:|\n| Été & <fils> | 12,50 € |\n\n---\n\n```\ncode\n```\n![x](https://exemple.test/i.png)',
};
const rows: FileDocument = {
  kind: 'document',
  title: 'Feuilles',
  sheets: [
    {
      name: 'Un/deux: [trois]',
      columns: ['Titre', 'Montant', 'Le', 'Fait'],
      rows: [
        ['=1+1', 12.5, '2026-12-24', true],
        ['Été; "là"', 1000, '2026-02-30', false],
        [null, 0, '2026-01-02T09:30', null],
      ],
    },
    { name: 'Un/deux: [trois]', columns: ['A'], rows: [] },
  ],
};
const style = { french: true };

describe('office files (spec 055)', () => {
  it('writes and reads back a Word document whole', async () => {
    const { bytes, mime } = await writeOffice(words, 'docx', style);
    const text = readOffice(bytes, 'a.docx', mime)!;
    for (const part of [
      'Compte rendu d’été',
      '## Décisions',
      'Texte fort, penché et lien.',
      '1.\tPremier',
      '2.\tDeuxième',
      '☑\tfait',
      'cité',
      '| Été & <fils> | 12,50 € |',
    ])
      // prettier-ignore
      expect(text).toContain(part);
    const parts = unzipSync(bytes);
    expect(strFromU8(parts['word/_rels/document.xml.rels']!)).toContain(
      'Target="https://exemple.test/a?b=1&amp;c=2"',
    );
    // A picture's address is never written: opening the file calls nobody.
    expect(Object.values(parts).map((p) => strFromU8(p)).join('')).not.toContain('i.png'); // prettier-ignore
  });
  it('writes sheets with real numbers and days, and never a formula', async () => {
    const { bytes, mime } = await writeOffice(rows, 'xlsx', style);
    const parts = unzipSync(bytes);
    const sheet = strFromU8(parts['xl/worksheets/sheet1.xml']!);
    expect(sheet).toContain('<c r="B2" s="4"><v>12.5</v></c>');
    expect(sheet).toContain('<c r="C2" s="2"><v>46380</v></c>');
    expect(sheet).not.toContain('<f>');
    expect(strFromU8(parts['xl/workbook.xml']!)).toContain('name="Un deux trois 2"');
    const text = readOffice(bytes, 'a.xlsx', mime)!;
    expect(text).toContain('| =1+1 | 12.5 | 2026-12-24 | TRUE |');
    expect(text).toContain('2026-02-30');
    expect(text).toContain('2026-01-02 09:30');
  });
  it('writes a CSV a French spreadsheet reads, formulas kept as words', async () => {
    const csv = new TextDecoder().decode((await writeOffice(rows, 'csv', style)).bytes);
    expect(csv).toContain("'=1+1;12,5;2026-12-24;oui");
    expect(csv).toContain('"Été; ""là""";1000');
  });
  it('writes a PDF with its words, its table and its accents', async () => {
    const { bytes } = await writeOffice({ ...words, sheets: rows.sheets }, 'pdf', style);
    const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
    for (const part of [
      'Compte rendu d’été',
      'Décisions',
      'Deuxième',
      'Été & <fils>',
      '24/12/2026',
      '1\u00a0000,00',
    ])
      // prettier-ignore
      expect(text.replace(/\s+/g, ' ')).toContain(part.replace(/\s+/g, ' '));
  });
  it('draws a diagram in both, writes a formula in signs, keeps one that is wrong as words (057)', async () => {
    const body =
      '```mermaid\nflowchart LR\n  A["Début"] --> B["Fin"]\n```\n\n$$x^2 \\in A$$\n\n```mermaid\nflowchart LR\n A[ (((\n```';
    const drawn: FileDocument = { kind: 'document', title: 'Dessin', body };
    const word = unzipSync((await writeOffice(drawn, 'docx', style)).bytes);
    expect([...word['word/media/1.png']!.slice(1, 4)]).toEqual([80, 78, 71]);
    expect(word['word/media/2.png']).toBeUndefined();
    const written = strFromU8(word['word/document.xml']!);
    expect(written).toContain('x² ∈ A');
    expect(written).toContain('A[ (((');
    const pdf = await getDocumentProxy((await writeOffice(drawn, 'pdf', style)).bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    for (const part of ['Début', 'Fin', '∈', 'A[ (((']) expect(text).toContain(part);
  });
  it('says what it cannot read, and refuses a file that opens too large', () => {
    expect(readOffice(new Uint8Array([1, 2]), 'a.bin')).toBeNull();
    expect(() => readOffice(new Uint8Array([1, 2]), 'a.docx')).toThrow();
  });
});
