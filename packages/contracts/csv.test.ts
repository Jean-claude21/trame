import { describe, expect, it } from 'vitest';
import { csvOf, type CsvField, type CsvRow } from './csv.ts';

const col = (key: string, kind: string, more: object = {}) =>
  ({ key, label: key, kind, ...more }) as CsvField;
const entry = (values: object) => ({ values }) as CsvRow;
const words = (french: boolean) => ({
  french,
  yes: 'yes',
  no: 'no',
  text: (_: CsvField, v: unknown) => `<${String(v)}>`,
});

describe('a table as a CSV file (spec 035)', () => {
  const cols = [
    col('title', 'text'),
    col('n', 'number'),
    col('p', 'money', { currency: 'EUR' }),
    col('ok', 'checkbox'),
    col('to', 'link'),
  ];
  const rows = [
    entry({ title: 'a;b "c"', n: 1.5, p: { amount: '-12.50', currency: 'EUR' }, ok: true }),
    entry({ title: '=1+1', to: 'id' }),
  ];
  it('writes for the spreadsheet of each language', () => {
    expect(csvOf(cols, rows, words(true))).toBe(
      '\uFEFFtitle;n;p (EUR);ok;to\r\n"a;b ""c""";1,5;-12,50;yes;\r\n\'=1+1;;;no;<id>\r\n',
    );
    expect(csvOf(cols, rows, words(false)).split('\r\n')[1]).toBe('"a;b ""c""",1.5,-12.50,yes,');
  });
  it('puts the currency beside the amounts when there are several', () => {
    const two = [...rows, entry({ title: 'z', p: { amount: '3.00', currency: 'USD' } })];
    const out = csvOf(cols.slice(0, 3), two, words(false)).split('\r\n');
    expect(out[0]).toBe('\uFEFFtitle,n,p,p (¤)');
    expect(out[3]).toBe('z,,3.00,USD');
  });
});
