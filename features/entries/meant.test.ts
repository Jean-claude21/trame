import { describe, expect, it } from 'vitest';
import { mergeValues, type Field } from './domain.ts';

const kept = (field: Partial<Field> & { kind: Field['kind'] }, raw: unknown) => {
  const done = mergeValues(
    [{ key: 'v', label: 'V', required: false, ...field } as Field],
    {},
    { v: raw },
  );
  return 'values' in done ? done.values.v : done.problem;
};
const refused = { code: 'bad_value' };

describe('values as they are said', () => {
  it.each([
    [{}, '2026-12-28', '2026-12-28'],
    [{}, '2026-12-28T20:00', '2026-12-28'],
    [{}, '2026-12-28T20:00:00.000Z', '2026-12-28'],
    [{}, '2026-12-28 20:00:00+01:00', '2026-12-28'],
    [{}, '28/12/2026', '2026-12-28'],
    [{}, '12/28/2026', '2026-12-28'],
    [{}, '28.12.2026', '2026-12-28'],
    [{}, '04/04/2026', '2026-04-04'],
    [{ time: true }, '2026-12-28 20:00', '2026-12-28T20:00'],
    [{ time: true }, '2026-12-28T20:00:00+01:00', '2026-12-28T20:00'],
    [{ time: true }, '28/12/2026 09:30', '2026-12-28T09:30'],
    [{ end: true }, '2026-12-28T10:00/2026-12-30T10:00', '2026-12-28/2026-12-30'],
    [{ end: true }, '28/12/2026/30/12/2026', '2026-12-28/2026-12-30'],
  ])('reads a date %j %s', (field, raw, value) => {
    expect(kept({ kind: 'date', deadline: false, ...field }, raw)).toBe(value);
  });
  it.each([
    '03/04/2026',
    '2026-02-30T10:00',
    '31/02/2026',
    'demain',
    '',
    20261228,
    '2026-12-28/2026-12-30',
  ])('refuses the date %s, and says what is expected', (raw) => {
    expect(kept({ kind: 'date', deadline: false }, raw)).toMatchObject({
      ...refused,
      expected: 'YYYY-MM-DD',
    });
  });

  it.each([
    ['12 €', '12.00', 'EUR'],
    ['12€', '12.00', 'EUR'],
    ['12 euros', '12.00', 'EUR'],
    ['1 234,50 €', '1234.50', 'EUR'],
    ['1,234.50', '1234.50', 'EUR'],
    ['1.234.567', '1234567.00', 'EUR'],
    ['EUR 12', '12.00', 'EUR'],
    ['12 USD', '12.00', 'USD'],
    [{ amount: '12 €', currency: 'EUR' }, '12.00', 'EUR'],
    [{ amount: 12, currency: 'eur' }, null, null],
  ])('reads the amount %j', (raw, amount, currency) => {
    const value = kept({ kind: 'money', currency: 'EUR' }, raw);
    if (amount) expect(value).toEqual({ amount, currency });
    else expect(value).toMatchObject(refused);
  });
  it.each([
    '1.999',
    '1,999',
    'entre 12 et 15 €',
    '12 dollars',
    '12 francs',
    'douze',
    '12-15',
    '1,2,3',
  ])('refuses the amount %s', (raw) =>
    expect(kept({ kind: 'money', currency: 'EUR' }, raw)).toMatchObject(refused),
  );
  it('knows a dollar or a franc by the field', () => {
    expect(kept({ kind: 'money', currency: 'CAD' }, '12 $')).toEqual({
      amount: '12.00',
      currency: 'CAD',
    });
    expect(kept({ kind: 'money', currency: 'XOF' }, '5 000 FCFA')).toEqual({
      amount: '5000.00',
      currency: 'XOF',
    });
  });

  it('reads a number with its own unit alone', () => {
    expect(kept({ kind: 'number', unit: 'kg' }, '80,5 kg')).toBe(80.5);
    expect(kept({ kind: 'number' }, '80')).toBe(80);
    expect(kept({ kind: 'number', unit: 'kg' }, '80 lb')).toMatchObject(refused);
  });
  it('reads a box and an option', () => {
    expect(kept({ kind: 'checkbox' }, 'oui')).toBe(true);
    expect(kept({ kind: 'checkbox' }, 'false')).toBe(false);
    expect(kept({ kind: 'checkbox' }, 'peut-être')).toMatchObject(refused);
    const options = ['Payée', 'À payer'];
    expect(kept({ kind: 'choice', options, multiple: false }, 'a payer')).toBe('À payer');
    expect(kept({ kind: 'choice', options, multiple: true }, 'payée')).toEqual(['Payée']);
    expect(kept({ kind: 'choice', options, multiple: false }, 'Peut-être')).toMatchObject({
      expected: 'one of: Payée, À payer',
    });
  });
});
