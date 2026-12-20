import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCALES } from './index.ts';

/** A message is a text, or a plural: one variant per count category. */
type Message = string | { match: Record<string, string> }[];
const texts = (message: Message): string[] =>
  typeof message === 'string' ? [message] : message.flatMap((v) => Object.values(v.match));

const read = (locale: string) =>
  JSON.parse(readFileSync(new URL(`./messages/${locale}.json`, import.meta.url), 'utf8')) as Record<
    string,
    Message
  >;

describe('messages', () => {
  it('have the same keys in every language, none empty', () => {
    const base = Object.keys(read('fr')).sort();
    for (const locale of LOCALES) {
      const messages = read(locale);
      expect(Object.keys(messages).sort()).toEqual(base);
      for (const [key, value] of Object.entries(messages)) {
        if (key === '$schema') continue;
        for (const text of texts(value)) expect(text.trim(), `${locale}.${key}`).not.toBe('');
      }
    }
  });
});
