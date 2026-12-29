import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { guardedFetch } from '@trame/adapter-mcp-client';
import { itemsOf } from '../services/feed/read.ts';
import { SERVICES } from '../services/index.ts';
import { numberIn, valueOn } from '../services/watch/read.ts';
import { workshop } from './app.ts';
import { allows } from './page.ts';

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>Le site</title>
<item><title>Ancien &amp; bon</title><link>/a</link><guid>n1</guid><pubDate>Mon, 01 Dec 2026 08:00:00 GMT</pubDate></item>
<item><title><![CDATA[Neuf]]></title><link>/b</link><guid>n2</guid><pubDate>Tue, 02 Dec 2026 08:00:00 GMT</pubDate>
<description><![CDATA[<p>Une <b>belle</b> chose</p>]]></description></item></channel></rss>`;
const PAGES: Record<string, [string, string]> = {
  '/robots.txt': ['text/plain', 'User-agent: *\nDisallow: /secret'],
  '/': [
    'text/html',
    '<link rel="alternate" type="application/rss+xml" href="/feed.xml"><p>Bonjour',
  ],
  '/feed.xml': ['application/rss+xml', RSS],
  '/shop': [
    'text/html',
    `<title>Casque</title><script type="application/ld+json">{"@graph":[{"@type":"Product","offers":{"price":"89.90","priceCurrency":"EUR"}}]}</script><p>Avant : 129,00 €</p>`,
  ],
  '/plain': ['text/html', '<title>Rien</title><p>Une page sans prix.</p>'],
  '/secret/x': ['text/html', '<p>12 €</p>'],
  '/big': ['text/html', 'x'.repeat(3_100_000)],
  '/bytes': ['image/png', 'x'],
};

describe('the workshop (spec 093)', () => {
  let site: Server;
  let base = '';
  const seen: string[] = [];
  const app = workshop({ services: SERVICES, token: 't0k', fetch: guardedFetch({ local: true }) });
  const ask = async (name: string, body: unknown, on = app, token = 't0k') => {
    const r = await on.request(`/v1/services/${name}/runs`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: r.status, body: (await r.json()) as Record<string, any> };
  };
  const code = async (name: string, input: unknown) =>
    (await ask(name, { input })).body.error?.code as string;

  beforeAll(async () => {
    site = createServer((q, r) => {
      seen.push(q.url!);
      const page = PAGES[q.url!];
      r.writeHead(page ? 200 : 404, { 'content-type': page?.[0] ?? 'text/html' }).end(page?.[1]);
    });
    await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  });
  afterAll(() => void site.close());

  it('C1: says what it does and for how much, to who holds the token', async () => {
    expect((await app.request('/health')).status).toBe(200);
    expect((await app.request('/v1/services')).status).toBe(401);
    expect((await ask('watch', { input: {} }, app, 'no')).status).toBe(401);
    const list = (await (
      await app.request('/v1/services', { headers: { authorization: 'Bearer t0k' } })
    ).json()) as { services: { name: string; price: number; input: { required: string[] } }[] };
    expect(list.services.map((s) => s.name)).toEqual(['watch', 'feed']);
    for (const s of list.services) {
      expect(s.price).toBeGreaterThan(0);
      expect(s.input.required).toEqual(['url']);
    }
    expect((await ask('nothing', {})).status).toBe(404);
    expect((await ask('watch', { input: { url: 'x' } })).body.error.code).toBe('invalid_input');
  });

  it('C2: reads a price in the page’s own data, not the struck one', async () => {
    const { body } = await ask('watch', { input: { url: `${base}/shop` } });
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({ title: 'Casque', value: 89.9, currency: 'EUR' });
    expect(body.rows[0].id).toMatch(/^[0-9a-f]{16}-\d{4}-\d{2}-\d{2}$/);
    expect(await code('watch', { url: `${base}/plain` })).toBe('nothing_found');
  });

  it('C2: reads it in tags, in the text, or beside words', () => {
    const page = '<title>P</title>';
    expect(
      valueOn(
        `${page}<meta property="product:price:amount" content="19.50"><meta property="product:price:currency" content="EUR">`,
        'prix',
      ),
    ).toMatchObject({ value: 19.5, currency: 'EUR' });
    expect(valueOn(`${page}<div>Total <b>25 000</b> F CFA</div>`, 'price')).toMatchObject({
      value: 25000,
      currency: 'XOF',
    });
    const rows = `${page}<table><tr><td>Abonnés</td><td>1,2 M</td></tr><tr><td>Places restantes : <b>14</b></td></tr></table>`;
    expect(valueOn(rows, 'places restantes')).toMatchObject({ value: 14 });
    expect(valueOn(rows, 'abonnes')).toMatchObject({ value: 1.2, text: '1,2 M' });
    expect(valueOn(rows, 'autre chose')).toBeNull();
    expect(valueOn('<script>var a="12 €"</script><p>rien</p>', 'price')).toBeNull();
  });

  it('C2: numbers as people write them', () => {
    for (const [text, n] of [
      ['1 299,90 €', 1299.9],
      ['$1,299.90', 1299.9],
      ['1.299 €', 1299],
      ['1.299.000', 1299000],
      ['0,5', 0.5],
      ['89', 89],
      ['aucun', null],
    ] as const)
      expect(numberIn(text)).toBe(n);
  });

  it('C3: finds the feed of a site and brings the newest first', async () => {
    const { body } = await ask('feed', { input: { url: base } });
    expect(body.rows).toEqual([
      {
        id: 'n2',
        title: 'Neuf',
        url: `${base}/b`,
        published_at: '2026-12-02T08:00:00.000Z',
        author: null,
        summary: 'Une belle chose',
      },
      expect.objectContaining({ id: 'n1', title: 'Ancien & bon' }),
    ]);
    const some = await ask('feed', {
      input: { url: `${base}/feed.xml`, words: 'belle, x', limit: 5 },
    });
    expect(some.body.rows).toHaveLength(1);
    expect(await code('feed', { url: `${base}/plain` })).toBe('no_feed');
  });

  it('C3: reads Atom and JSON feeds too', () => {
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>c</title><entry><id>yt:1</id><title>Vidéo</title><link rel="alternate" href="https://v.test/1"/><author><name>Ada</name><uri>u</uri></author><published>2026-12-01T00:00:00+00:00</published></entry></feed>`;
    expect(itemsOf(atom, 'https://v.test')).toMatchObject([
      { id: 'yt:1', title: 'Vidéo', url: 'https://v.test/1', author: 'Ada' },
    ]);
    const json = JSON.stringify({
      version: 'https://jsonfeed.org/version/1.1',
      items: [{ id: 7, url: '/7', content_html: '<p>Sept</p>' }],
    });
    expect(itemsOf(json, 'https://j.test')).toMatchObject([
      { id: '7', title: 'Sept', url: 'https://j.test/7' },
    ]);
    expect(itemsOf('<html><p>x</p></html>', 'https://j.test')).toBeNull();
  });

  it('C4: refuses what is inside, what the site forbids, what is too large or no page', async () => {
    const open = workshop({ services: SERVICES, token: null, fetch: guardedFetch() });
    for (const url of [base, 'https://localhost/x', 'https://169.254.169.254/latest'])
      expect((await ask('watch', { input: { url } }, open)).body.error.code).toBe(
        'address_refused',
      );
    expect(await code('watch', { url: `${base}/secret/x` })).toBe('site_refuses');
    expect(await code('watch', { url: `${base}/big` })).toBe('page_too_large');
    expect(await code('watch', { url: `${base}/bytes` })).toBe('not_a_page');
    expect(await code('watch', { url: `${base}/missing` })).toBe('page_not_found');
  });

  it('C4: the rules of a site, as the norm reads them', () => {
    const rules = 'User-agent: *\nDisallow: /\nAllow: /public\n\nUser-agent: other\nDisallow:';
    expect(allows(rules, '/x')).toBe(false);
    expect(allows(rules, '/public/a')).toBe(true);
    expect(
      allows('User-agent: TrameServices\nDisallow: /a\n\nUser-agent: *\nDisallow: /', '/b'),
    ).toBe(true);
    expect(allows('User-agent: *\nDisallow: /*.pdf$', '/x/y.pdf')).toBe(false);
    expect(allows('', '/x')).toBe(true);
  });

  it('C5: the same number works once; a failure may be asked again', async () => {
    const count = () => seen.filter((u) => u === '/shop').length;
    const before = count();
    const body = { key: 'run-1', input: { url: `${base}/shop` } };
    const [a, b] = await Promise.all([ask('watch', body), ask('watch', body)]);
    expect(a.body).toEqual(b.body);
    expect(count() - before).toBe(1);
    const lost = { key: 'run-2', input: { url: `${base}/plain` } };
    const plain = () => seen.filter((u) => u === '/plain').length;
    const first = plain();
    await ask('watch', lost);
    await ask('watch', lost);
    expect(plain() - first).toBe(2);
  });
});
