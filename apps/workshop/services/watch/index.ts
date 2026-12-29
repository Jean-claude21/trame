import { createHash } from 'node:crypto';
import { z } from 'zod';
import { Refused, service } from '../../src/contract.ts';
import { openPage } from '../../src/page.ts';
import { valueOn } from './read.ts';

export const watch = service({
  name: 'watch',
  title: 'Watch a page',
  description:
    'Reads one value on a public web page each time it runs: its price, or the number or words beside the words given. One row a day, so the values make a curve. Not for pages that need a sign-in.',
  input: z.object({
    url: z
      .url({ protocol: /^https?$/ })
      .max(2000)
      .describe('The page’s full address.'),
    what: z
      .string()
      .trim()
      .max(120)
      .default('price')
      .describe('« price », or the exact words written just before the value on the page.'),
  }),
  gives: {
    id: 'the page and the day',
    title: 'the page’s name',
    value: 'the number read, or null',
    currency: 'of a price',
    text: 'what was read, as written',
    day: 'YYYY-MM-DD',
    url: 'the page',
  },
  price: 1000,
  async run({ url, what }, work) {
    const page = await openPage(work, url);
    const found = valueOn(page.text, what);
    if (!found) throw new Refused('nothing_found', what);
    const day = work.now.toISOString().slice(0, 10);
    const name = createHash('sha256').update(`${url} ${what.toLowerCase()}`).digest('hex');
    return [{ id: `${name.slice(0, 16)}-${day}`, ...found, day, url }];
  },
});
