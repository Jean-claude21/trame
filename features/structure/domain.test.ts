import { describe, expect, it } from 'vitest';
import { Field, fieldsProblem, keyFrom, kindChangeAllowed, normalize } from './domain.ts';
import { guardType, type KnownType } from './domain-guard.ts';

const title = { key: 'title', label: 'Titre', kind: 'text' as const };
const expense: KnownType = {
  id: 't1',
  name: 'Dépense',
  aliases: ['Frais'],
  fields: [
    title,
    { key: 'amount', label: 'Montant', kind: 'money' },
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'cat', label: 'Catégorie', kind: 'choice' },
  ],
};

describe('structure domain', () => {
  it('normalizes names: accents, case, plural (C5)', () => {
    expect(normalize('  Dépenses ')).toBe(normalize('depense'));
    expect(normalize('Impôts')).toBe('impot');
    expect(normalize('Bus')).toBe('bus');
  });

  it('refuses a taken name or other name (C5)', () => {
    expect(guardType({ name: 'dépenses', fields: [] }, [expense])).toMatchObject({
      verdict: 'taken',
      type: { id: 't1' },
    });
    expect(guardType({ name: 'Achat', aliases: ['FRAIS'], fields: [] }, [expense])).toMatchObject({
      verdict: 'taken',
      name: 'FRAIS',
    });
  });

  it('says close for a near name or near fields, never guesses meaning (C6)', () => {
    expect(guardType({ name: 'Dépence', fields: [] }, [expense])).toMatchObject({
      verdict: 'close',
      reason: 'name',
    });
    const achat = {
      name: 'Achat',
      fields: [
        title,
        { key: 'm', label: 'Montant', kind: 'money' as const },
        { key: 'd', label: 'Date', kind: 'date' as const },
        { key: 'c', label: 'Catégorie', kind: 'choice' as const },
      ],
    };
    expect(guardType(achat, [expense])).toMatchObject({ verdict: 'close', reason: 'fields' });
    expect(guardType({ name: 'Achat', fields: [title] }, [expense])).toEqual({ verdict: 'free' });
    expect(
      guardType({ name: 'Bail', fields: [] }, [{ ...expense, name: 'Bal', aliases: [] }]),
    ).toEqual({ verdict: 'free' });
    expect(guardType({ name: 'Dépense', fields: [] }, [expense], 't1')).toEqual({
      verdict: 'free',
    });
  });

  it('parts add up to a figure, a share has its people (spec 140)', () => {
    const [self, whole] = ['6b3f2a10-4c5d-4e6f-8a9b-0c1d2e3f4a5b', '7b3f2a10-4c5d-4e6f-8a9b-0c1d2e3f4a5b']; // prettier-ignore
    const parse = (f: unknown[]) => f.map((x) => Field.parse(x));
    const sum = { key: 'sum', label: 'S', kind: 'money' };
    const link = (parts: object) => ({ key: 'of', label: 'O', kind: 'link', target: whole, parts });
    const others = new Map([[whole, parse([title, sum])]]);
    const say = (...f: unknown[]) => fieldsProblem(parse([title, sum, ...f]), new Set([self, whole]), others, self); // prettier-ignore
    expect(say(link({ of: 'sum', total: 'sum' }))).toBeNull();
    for (const wrong of [
      { of: 'title', total: 'sum' },
      { of: 'sum', total: 'lost' },
      { of: 'sum', total: 'sum', from: 'title' },
    ])
      // prettier-ignore
      expect(say(link(wrong))).toEqual({ code: 'parts', key: 'of' });
    const split = (s: object) => ({ key: 'w', label: 'W', kind: 'choice', options: [], split: s });
    expect(say(split({ of: 'sum' }))).toBeNull();
    expect(say(split({ of: 'sum', settled: 'title' }))).toEqual({ code: 'split', key: 'w' });
  });
  it('checks fields: title, keys, options, links in the space (C2, C3)', () => {
    const parse = (f: unknown[]) => f.map((x) => Field.parse(x));
    expect(fieldsProblem(parse([{ key: 'name', label: 'Nom', kind: 'text' }]), new Set())).toEqual({
      code: 'title_missing',
    });
    expect(
      fieldsProblem(parse([title, { key: 'title', label: 'X', kind: 'date' }]), new Set()),
    ).toEqual({ code: 'duplicate_key', key: 'title' });
    expect(
      fieldsProblem(
        parse([title, { key: 'st', label: 'État', kind: 'choice', options: ['Payée', 'payee'] }]),
        new Set(),
      ),
    ).toMatchObject({ code: 'duplicate_option' });
    const target = '6b3f2a10-4c5d-4e6f-8a9b-0c1d2e3f4a5b';
    expect(
      fieldsProblem(parse([title, { key: 'to', label: 'Lié', kind: 'link', target }]), new Set()),
    ).toMatchObject({ code: 'link_outside_space' });
    expect(
      fieldsProblem(
        parse([title, { key: 'to', label: 'Lié', kind: 'link', target }]),
        new Set([target]),
      ),
    ).toBeNull();
    expect(Field.safeParse({ key: 'c', label: 'C', kind: 'choice', options: [] }).success).toBe(
      false,
    );
    expect(Field.safeParse({ key: 'Bad Key', label: 'C', kind: 'text' }).success).toBe(false);
    expect(Field.safeParse({ key: 'x', label: 'C', kind: 'formula' }).success).toBe(false);
  });

  it('allows only compatible kind changes (C4)', () => {
    expect(kindChangeAllowed('text', 'choice')).toBe(true);
    expect(kindChangeAllowed('money', 'number')).toBe(true);
    expect(kindChangeAllowed('date', 'text')).toBe(false);
    expect(kindChangeAllowed('file', 'link')).toBe(false);
  });

  it('makes stable keys from labels', () => {
    expect(keyFrom('Expire le')).toBe('expire_le');
    expect(keyFrom('Montant (€)')).toBe('montant');
    expect(keyFrom('Date', new Set(['date', 'date_2']))).toBe('date_3');
    expect(keyFrom('2e adresse')).toBe('f_2e_adresse');
  });
});
