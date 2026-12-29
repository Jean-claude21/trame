import { describe, expect, it } from 'vitest';
import { workshopClient } from './index.ts';

const answering = (status: number, body: unknown, seen: Request[] = []) =>
  (async (url: string, init?: RequestInit) => {
    seen.push(new Request(url, init));
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;

describe('the workshop, called by Trame (spec 093)', () => {
  it('gives its services as actions, with their price', async () => {
    const seen: Request[] = [];
    const services = [
      {
        name: 'a',
        title: 'A',
        description: 'Reads.',
        input: {},
        gives: { id: 'its id' },
        price: 7,
      },
    ];
    const client = workshopClient({
      url: 'http://w.test/',
      token: 'secret',
      fetch: answering(200, { services }, seen),
    });
    const [a] = await client.actions();
    expect(a).toMatchObject({ name: 'a', price: 7, reads: true });
    expect(a!.description).toContain('id (its id)');
    expect(seen[0]!.url).toBe('http://w.test/v1/services');
    expect(seen[0]!.headers.get('authorization')).toBe('Bearer secret');
  });

  it('sends the key of the call, and says a failure as one', async () => {
    const seen: Request[] = [];
    const ok = workshopClient({ url: 'http://w.test', fetch: answering(200, { rows: [] }, seen) });
    expect(await ok.call('a', { url: 'x' }, 'k1')).toMatchObject({ failed: false });
    expect(await seen[0]!.json()).toEqual({ input: { url: 'x' }, key: 'k1' });
    const refused = { error: { code: 'site_refuses', words: 'robots' } };
    const no = workshopClient({ url: 'http://w.test', fetch: answering(422, refused) });
    expect(await no.call('a', {}, 'k')).toEqual({ text: 'site_refuses: robots', failed: true });
    const gone = workshopClient({
      url: 'http://w.test',
      fetch: (async () => {
        throw new Error('down');
      }) as unknown as typeof fetch,
    });
    expect(await gone.call('a', {}, 'k')).toEqual({ text: 'unreachable', failed: true });
  });
});
