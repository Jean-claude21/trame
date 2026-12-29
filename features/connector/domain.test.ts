import { describe, expect, it } from 'vitest';
import { fieldDefinition, valueLine } from './domain.ts';

describe('connector domain', () => {
  const names = (id: string) => (id === 't-1' ? 'Accounts' : undefined);

  it('gives a field whole, defaults left out, the names it points to alongside (spec 030)', () => {
    expect(
      JSON.parse(
        fieldDefinition(
          {
            key: 'state',
            label: 'State',
            kind: 'choice',
            options: ['a', 'b'],
            multiple: false,
            colors: { a: 'green' },
          },
          names,
        ),
      ),
    ).toEqual({
      key: 'state',
      label: 'State',
      kind: 'choice',
      options: ['a', 'b'],
      colors: { a: 'green' },
    });
    expect(
      JSON.parse(
        fieldDefinition({ key: 'account', label: 'Account', kind: 'link', target: 't-1' }, names),
      ),
    ).toMatchObject({ target: 't-1', targetName: 'Accounts' });
    expect(
      JSON.parse(
        fieldDefinition(
          { key: 'n', label: 'N', kind: 'rollup', from: { type: 't-1', link: 'x' }, op: 'count' },
          names,
        ),
      ),
    ).toMatchObject({ fromTypeName: 'Accounts', computed: true });
    expect(
      JSON.parse(fieldDefinition({ key: 'title', label: 'Name', kind: 'text' }, names)),
    ).toMatchObject({
      required: true,
    });
  });

  it('writes a value as plain text', () => {
    expect(valueLine({ kind: 'money', currency: 'EUR' }, { amount: '12.50' })).toBe('12.50 EUR');
    expect(valueLine({ kind: 'checkbox' }, true)).toBe('yes');
  });
});
