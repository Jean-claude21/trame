import { strToU8 } from 'fflate';
import type { FileDocument, FileFormat } from '@trame/contracts';
import { writePdf } from './pdf.ts';
import { MIME, writeCsv, writeSheets, writeWord, type Style, type Written } from './write.ts';

export { readOffice } from './read.ts';
export type { Style, Written } from './write.ts';

/** A document as a file of the format asked. */
export async function writeOffice(
  d: FileDocument,
  format: FileFormat,
  style: Style,
): Promise<Written> {
  const sheets = d.sheets ?? [];
  const bytes =
    format === 'pdf'
      ? new Uint8Array(await writePdf(d, style))
      : format === 'docx'
        ? await writeWord(d, style)
        : format === 'xlsx'
          ? writeSheets(sheets)
          : format === 'csv'
            ? writeCsv(sheets[0]!, style)
            : strToU8(`# ${d.title}\n\n${d.body ?? ''}\n`);
  return { bytes, mime: MIME[format] };
}
