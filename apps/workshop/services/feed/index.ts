import { z } from 'zod';
import { Refused, service } from '../../src/contract.ts';
import { openPage } from '../../src/page.ts';
import { feedOf, itemsOf } from './read.ts';

const ACCEPT =
  'application/rss+xml,application/atom+xml,application/feed+json,application/xml;q=0.9,text/html;q=0.8';

export const feed = service({
  name: 'feed',
  title: 'Follow a site',
  description:
    'Brings the latest things a site publishes: news, articles, episodes, videos of a channel, new versions. Give the site’s or the channel’s own address: its feed (RSS, Atom, JSON) is found from it. The newest come first.',
  input: z.object({
    url: z
      .url({ protocol: /^https?$/ })
      .max(2000)
      .describe('The address of the site, of its page of news, or of its feed.'),
    words: z
      .string()
      .trim()
      .max(120)
      .default('')
      .describe('Only what holds one of these words, separated by commas; empty: everything.'),
    limit: z.int().min(1).max(50).default(20).describe('At most this many.'),
  }),
  gives: {
    id: 'the item’s own number',
    title: 'its title',
    url: 'its address',
    published_at: 'when it came out',
    author: 'who made it',
    summary: 'its first words',
  },
  price: 1000,
  async run({ url, words, limit }, work) {
    let page = await openPage(work, url, ACCEPT);
    let items = itemsOf(page.text, page.url);
    if (!items) {
      const at = feedOf(page.text, page.url);
      if (!at) throw new Refused('no_feed');
      page = await openPage(work, at, ACCEPT);
      items = itemsOf(page.text, page.url);
    }
    if (!items) throw new Refused('no_feed');
    const wanted = words
      .split(',')
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean);
    return items
      .filter(
        (i) =>
          !wanted.length ||
          wanted.some((w) => `${i.title} ${i.summary ?? ''}`.toLowerCase().includes(w)),
      )
      .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''))
      .slice(0, limit);
  },
});
