import { describe, expect, it } from 'vitest';
import { catalogueClient } from './index.ts';

const answering = (
  status: number,
  body: string,
  headers: Record<string, string>,
  seen: Request[],
) =>
  (async (url: string, init?: RequestInit) => {
    seen.push(new Request(url, init));
    return new Response(body, { status, headers });
  }) as typeof fetch;
const client = (status: number, body: unknown, headers: Record<string, string> = {}) => {
  const seen: Request[] = [];
  const it = catalogueClient({
    key: 'k',
    fetch: answering(status, JSON.stringify(body), headers, seen),
  });
  return { it, seen };
};

describe('the outside catalogue, on Trame’s key (spec 093)', () => {
  it('searches free, and keeps what is needed to choose', async () => {
    const { it: c, seen } = client(200, {
      results: [{ id: 'x.y', name: 'X', cost: 1, secretly_long: 'no' }],
    });
    const r = await c.call('catalog_search', { query: 'jobs in Paris', limit: 99 });
    expect(JSON.parse(r.text)).toEqual({ results: [{ id: 'x.y', name: 'X', cost: 1 }] });
    expect(r).not.toHaveProperty('cost');
    expect(seen[0]!.url).toContain('q=jobs%20in%20Paris&limit=10');
  });

  it('calls with a ceiling, and gives the price the service itself says', async () => {
    const { it: c, seen } = client(200, { data: [] }, { 'x-treg-cost-micro': '3900' });
    const r = await c.call('catalog_call', { id: 'x.y', body: { q: 1 } });
    expect(r).toMatchObject({ failed: false, cost: 3900 });
    expect(seen[0]!.method).toBe('POST');
    expect(seen[0]!.headers.get('x-treg-route-max-cost')).toBe('0.05');
  });

  it('a refusal keeps what it cost Trame; an id that is none is never sent', async () => {
    const { it: c } = client(422, 'no', { 'x-treg-cost-micro': '10' });
    expect(await c.call('catalog_call', { id: 'x.y' })).toMatchObject({ failed: true, cost: 10 });
    const other = client(200, {});
    expect(await other.it.call('catalog_show', { id: '../me' })).toMatchObject({ failed: true });
    expect(other.seen).toHaveLength(0);
  });
});
