import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCALES } from './index.ts';

const read = (locale: string) =>
  JSON.parse(readFileSync(new URL(`./messages/${locale}.json`, import.meta.url), 'utf8')) as Record<
    string,
    string
  >;

describe('messages', () => {
  it('have the same keys in every language, none empty', () => {
    const base = Object.keys(read('fr')).sort();
    for (const locale of LOCALES) {
      const messages = read(locale);
      expect(Object.keys(messages).sort()).toEqual(base);
      for (const [key, value] of Object.entries(messages)) {
        if (key !== '$schema') expect(value.trim(), `${locale}.${key}`).not.toBe('');
      }
    }
  });
});
