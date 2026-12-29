import { describe, expect, it } from 'vitest';
import { Field } from '@trame/structure';
import {
  checkDate,
  checkValue,
  dayOf,
  exactAmount,
  fold,
  mergeProvenance,
  mergeValues,
  searchWords,
} from './domain.ts';
import { ChangeInput } from './operations.ts';

const f = (x: unknown) => Field.parse(x);
const uuid = '6b3f2a10-4c5d-4e6f-8a9b-0c1d2e3f4a5b';

describe('entries domain', () => {
  it('keeps amounts exact, never a rounding float (C2)', () => {
    expect(exactAmount('23,4')).toBe('23.40');
    expect(exactAmount(0.1)).toBe('0.10');
    expect(exactAmount('007.05')).toBe('7.05');
    expect(exactAmount('1.005')).toBeNull();
    expect(exactAmount('abc')).toBeNull();
    expect(checkValue(f({ key: 'm', label: 'M', kind: 'money' }), 12)).toEqual({
      amount: '12.00',
      currency: 'EUR',
    });
    expect(
      checkValue(f({ key: 'm', label: 'M', kind: 'money' }), { amount: '5', currency: 'XOF' }),
    ).toEqual({ amount: '5.00', currency: 'XOF' });
  });

  it('checks every kind (C2)', () => {
    const date = f({ key: 'd', label: 'D', kind: 'date' });
    expect(checkValue(date, '2031-03-12')).toBe('2031-03-12');
    expect(checkValue(date, '2026-02-30')).toBeUndefined();
    const choice = f({ key: 'c', label: 'C', kind: 'choice', options: ['À payer', 'Payée'] });
    expect(checkValue(choice, 'Payée')).toBe('Payée');
    expect(checkValue(choice, 'Autre')).toBeUndefined();
    const many = f({ key: 'c', label: 'C', kind: 'choice', options: ['A', 'B'], multiple: true });
    expect(checkValue(many, ['B', 'A', 'B'])).toEqual(['B', 'A']);
    expect(checkValue(f({ key: 'n', label: 'N', kind: 'number' }), Number.NaN)).toBeUndefined();
    expect(
      checkValue(f({ key: 'x', label: 'X', kind: 'file' }), [
        { file: uuid.toUpperCase(), role: ' recto ' },
      ]),
    ).toEqual([{ file: uuid, role: 'recto' }]);
    expect(checkValue(f({ key: 'x', label: 'X', kind: 'file' }), ['not-a-file'])).toBeUndefined();
    expect(checkValue(f({ key: 'l', label: 'L', kind: 'link', target: uuid }), uuid)).toBe(uuid);
    expect(checkValue(f({ key: 't', label: 'T', kind: 'text' }), '   ')).toBeUndefined();
  });

  it('merges a patch, clears with null, refuses unknown keys, needs a title or a text (C1, C2)', () => {
    const fields = [
      f({ key: 'title', label: 'Titre', kind: 'text' }),
      f({ key: 'n', label: 'N', kind: 'number' }),
    ];
    expect(mergeValues(fields, { title: 'A', n: 1 }, { n: null })).toEqual({
      values: { title: 'A' },
    });
    expect(mergeValues(fields, {}, { zzz: 1 })).toEqual({
      problem: { code: 'unknown_field', key: 'zzz' },
    });
    expect(mergeValues(fields, {}, { n: 2 }, true)).toEqual({
      problem: { code: 'required', key: 'title' },
    });
    // An update may leave out a required value it does not touch, never clear it (021 C3).
    expect(mergeValues(fields, { n: 1 }, { n: 2 })).toEqual({ values: { n: 2 } });
    expect(mergeValues(fields, { title: 'A' }, { title: null })).toEqual({
      problem: { code: 'required', key: 'title' },
    });
    // A collection where the title is optional and the text required, like « Notes ».
    const notes = [
      f({ key: 'title', label: 'Titre', kind: 'text', required: false }),
      f({ key: 'text', label: 'Texte', kind: 'text', long: true, required: true }),
    ];
    expect(mergeValues(notes, {}, { text: 'Appeler le plombier' }, true)).toEqual({
      values: { text: 'Appeler le plombier' },
    });
    expect(mergeValues(notes, {}, { title: 'Sans texte' }, true)).toMatchObject({
      problem: { code: 'required', key: 'text' },
    });
  });

  it('keeps provenance per value, said by default (C3)', () => {
    expect(mergeProvenance({ a: { how: 'read', from: 'f1' } }, { b: 1, a: null }, {})).toEqual({
      b: { how: 'said' },
    });
    expect(
      mergeProvenance(
        {},
        { exp: '2031-03-12' },
        { exp: { how: 'read', from: 'f1', quote: 'EXP 12.03.2031' } },
      ),
    ).toEqual({
      exp: { how: 'read', from: 'f1', quote: 'EXP 12.03.2031' },
    });
  });

  it('describes a batch with who, through what and why (C4, C8)', () => {
    expect(ChangeInput.safeParse({ ops: [] }).success).toBe(false);
    const parsed = ChangeInput.parse({
      ops: [{ op: 'entry.delete', entry: uuid }],
      said: 'supprime ça',
      via: 'chat',
      access: 'Claude',
    });
    expect(parsed).toMatchObject({ via: 'chat', access: 'Claude', propose: false });
  });
});

describe('search words (spec 010)', () => {
  it('folds case, accents, ligatures and apostrophes as the database does', () => {
    expect(fold('Bail de l’ATELIER Œuvre Électricité')).toBe(
      "bail de l'atelier oeuvre electricite",
    );
    expect(searchWords('  Légumes  legumes oeuvre ')).toEqual(['legumes', 'oeuvre']);
    expect(searchWords('   ')).toEqual([]);
    expect(searchWords('a b c d e f g h i j')).toHaveLength(8);
  });
});

describe('dates with an hour and an end, and yes or no (spec 022)', () => {
  const day = {
    key: 'd',
    label: 'D',
    kind: 'date' as const,
    deadline: false,
    time: false,
    end: false,
  };
  const timed = { ...day, time: true };
  const span = { ...day, time: true, end: true };
  it('keeps a day, a day with its hour, and an interval in time order', () => {
    expect(checkDate(day, '2026-12-21')).toBe('2026-12-21');
    expect(checkDate(day, '2026-12-21T09:30')).toBeUndefined();
    expect(checkDate(timed, '2026-12-21T09:30')).toBe('2026-12-21T09:30');
    expect(checkDate(timed, '2026-12-21')).toBe('2026-12-21T00:00');
    expect(checkDate(timed, '2026-12-21T24:00')).toBeUndefined();
    expect(checkDate(timed, '2026-02-30T10:00')).toBeUndefined();
    expect(checkDate(timed, '2026-12-21T09:30/2026-12-21T10:30')).toBeUndefined();
    expect(checkDate(span, '2026-12-21T09:30/2026-12-21T10:30')).toBe(
      '2026-12-21T09:30/2026-12-21T10:30',
    );
    expect(checkDate(span, '2026-12-21T09:30/')).toBe('2026-12-21T09:30');
    expect(checkDate(span, '2026-12-21T10:30/2026-12-21T09:30')).toBeUndefined();
    expect(checkDate({ ...day, end: true }, '2026-12-21/2026-12-24')).toBe('2026-12-21/2026-12-24');
    expect(dayOf('2026-12-21T09:30/2026-12-22T10:00')).toBe('2026-12-21');
  });
  it('keeps yes and no as booleans, nothing else', () => {
    const box = { key: 'done', label: 'Fait', kind: 'checkbox' as const };
    expect(checkValue(box, true)).toBe(true);
    expect(checkValue(box, false)).toBe(false);
    expect(checkValue(box, 'yes')).toBeUndefined();
  });
});
