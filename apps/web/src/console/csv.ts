import { isComputed, type Entry, type Field, type Value } from './api.ts';

/** What the page's language asks of a spreadsheet file: separator, decimal mark, words. */
export interface CsvWords {
  french: boolean;
  yes: string;
  no: string;
  /** The names of linked entries and of files, as the screen shows them. */
  text: (field: Field, value: Value) => string;
}

/** A cell, quoted when it must be. Text that a spreadsheet would run as a formula stays text. */
function cell(value: string, separator: string, isText: boolean): string {
  const safe = isText && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return safe.includes('"') || safe.includes(separator) || /[\r\n]/.test(safe)
    ? `"${safe.replaceAll('"', '""')}"`
    : safe;
}

/**
 * The rows on screen as a CSV file (spec 035): the same columns, in the same order. Numbers and
 * amounts are bare, so a spreadsheet adds them up; the currency is in the column's name, or in a
 * column beside it when a column holds several. Dates stay as `2026-12-22`.
 */
export function csvOf(columns: Field[], entries: Entry[], words: CsvWords): string {
  const separator = words.french ? ';' : ',';
  const decimal = (n: string) => (words.french ? n.replace('.', ',') : n);
  const money = (v: Value | undefined) =>
    typeof v === 'object' && v !== null && 'amount' in v
      ? (v as { amount: string; currency: string })
      : null;
  const cols = columns.map((field) => {
    const currencies = new Set(entries.flatMap((e) => money(e.values[field.key])?.currency ?? []));
    return { field, currencies };
  });
  const line = (cells: string[]) => cells.join(separator);
  const head = cols.flatMap(({ field, currencies }) =>
    currencies.size === 1
      ? [cell(`${field.label} (${[...currencies][0]})`, separator, true)]
      : currencies.size > 1
        ? [cell(field.label, separator, true), cell(`${field.label} (¤)`, separator, true)]
        : [cell(field.label, separator, true)],
  );
  const rows = entries.map((entry) =>
    line(
      cols.flatMap(({ field, currencies }) => {
        const value = entry.values[field.key];
        const amount = money(value);
        if (currencies.size > 1)
          return amount ? [decimal(amount.amount), amount.currency] : ['', ''];
        if (amount) return [decimal(amount.amount)];
        if (field.kind === 'checkbox') return [value === true ? words.yes : words.no];
        if (value === undefined) return [''];
        if (typeof value === 'number') return [decimal(String(value))];
        if (typeof value === 'boolean') return [value ? words.yes : words.no];
        const plain =
          typeof value === 'string' && !['link', 'person'].includes(field.kind)
            ? value
            : words.text(field, value);
        return [cell(plain, separator, !(field.kind === 'date' || isComputed(field)))];
      }),
    ),
  );
  // The mark at the start tells a spreadsheet the file is UTF-8, accents included.
  return `\uFEFF${[line(head), ...rows].join('\r\n')}\r\n`;
}

/** Hands a text to the person as a file. */
export const saveText = (name: string, mime: string, text: string) =>
  saveFile(name, new Blob([text], { type: `${mime};charset=utf-8` }));
export function saveFile(name: string, file: Blob): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
