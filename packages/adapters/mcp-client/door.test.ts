import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiAddress } from './api.ts';
import {
  isInside,
  pageOpener,
  pictureKind,
  pictureOpener,
  refusal,
  toolDoor,
  type Link,
} from './index.ts';

/** A small service: an MCP server with a sign-in, and a web API, as the real ones answer. */
let server: Server;
let base = '';
const seen: string[] = [];
let live = 'token-1';
let scope = '';
beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const url = new URL(req.url!, base);
      const say = (status: number, json: unknown, headers = {}) =>
        res
          .writeHead(status, { 'content-type': 'application/json', ...headers })
          .end(JSON.stringify(json));
      const bearer = req.headers.authorization;
      seen.push(`${req.method} ${url.pathname}`);
      if (url.pathname === '/.well-known/oauth-protected-resource/mcp')
        return say(200, { resource: `${base}/mcp`, authorization_servers: [base] });
      if (url.pathname === '/.well-known/oauth-authorization-server')
        return say(200, {
          issuer: base,
          authorization_endpoint: `${base}/allow`,
          token_endpoint: `${base}/token`,
          registration_endpoint: `${base}/register`,
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
        });
      if (url.pathname === '/register')
        return say(201, { ...JSON.parse(body), client_id: 'trame-1' });
      if (url.pathname === '/token') {
        const form = new URLSearchParams(body);
        if (form.get('grant_type') === 'refresh_token') live = 'token-2';
        return say(200, {
          access_token: live,
          token_type: 'Bearer',
          refresh_token: 'renew-1',
          expires_in: 3600,
          ...(scope ? { scope } : {}),
        });
      }
      if (url.pathname.startsWith('/v1/'))
        return bearer === 'Bearer k'
          ? say(200, { path: url.pathname, query: url.search, method: req.method })
          : say(401, {});
      if (url.pathname === '/page')
        return res
          .writeHead(200, { 'content-type': 'text/html; charset=iso-8859-1' })
          .end(
            Buffer.concat([
              Buffer.from('<title>\xe9t\xe9</title>', 'latin1'),
              Buffer.alloc(900_000, 32),
            ]),
          );
      if (url.pathname !== '/mcp') return say(404, {});
      if (bearer !== `Bearer ${live}`)
        return say(
          401,
          {},
          {
            'www-authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`,
          },
        );
      if (req.method !== 'POST') return say(405, {});
      const { id, method, params } = JSON.parse(body);
      const answer = (result: unknown) => say(200, { jsonrpc: '2.0', id, result });
      if (method === 'initialize')
        return answer({
          protocolVersion: params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: 'small', version: '1' },
        });
      if (method === 'tools/list')
        return answer({
          tools: [
            { name: 'look', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } },
            { name: 'send', description: 'Sends', inputSchema: { type: 'object' } },
          ],
        });
      if (method === 'tools/call')
        return answer({ content: [{ type: 'text', text: `did ${params.name}` }] });
      if (id === undefined) return res.writeHead(202).end();
      return say(200, { jsonrpc: '2.0', id, error: { code: -32601, message: 'no' } });
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const options = {
  redirectUri: 'https://console.test/auth/tools/callback',
  siteUrl: 'https://c.test',
};
function link(more: Partial<Link> = {}): Link {
  const l: Link = {
    id: '1',
    kind: 'mcp',
    address: `${base}/mcp`,
    auth: 'oauth',
    secrets: {},
    save: async (secrets) => void (l.secrets = JSON.parse(JSON.stringify(secrets))),
    ...more,
  };
  return l;
}

describe('the door to connected tools (spec 048)', () => {
  it('C1 C7: signs in at the service, reads its actions, calls one, renews an old access alone', async () => {
    const door = toolDoor({ ...options, local: true });
    const l = link();
    await expect(door.actions(l)).rejects.toMatchObject({ reason: 'sign_in' });
    const url = new URL((await door.begin(l, 'my-state'))!);
    expect(url.pathname).toBe('/allow');
    expect(url.searchParams.get('state')).toBe('my-state');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    await door.finish(l, new URLSearchParams({ code: 'c', state: 'my-state' }));
    expect(await door.actions(l)).toMatchObject([
      { name: 'look', reads: true },
      { name: 'send', reads: false, description: 'Sends' },
    ]);
    // The service no longer takes the first access: a second one is fetched without the person.
    live = 'other';
    expect(await door.call(l, 'send', { a: 1 })).toEqual({ text: 'did send', failed: false });
    expect(JSON.stringify(l.secrets)).toContain('token-2');
  });

  it('G1: tells a service that is off from a missing agreement, in its own words, never a key', () => {
    const said = (message: string, more = {}) =>
      `Error POSTing to endpoint: ${JSON.stringify({ error: { code: 403, message, ...more } })}`;
    expect(
      refusal(
        said(
          'Mail API has not been used in project 12 before. Enable it by visiting https://x.test/enable then retry.',
        ),
      ),
    ).toMatchObject({
      reason: 'service_off',
      words:
        'Mail API has not been used in project 12 before. Enable it by visiting https://x.test/enable then retry.',
    });
    expect(refusal(said('Request had insufficient authentication scopes.')).reason).toBe(
      'not_allowed',
    );
    const other = refusal(said(`Bad token ${'aB3_'.repeat(12)}`));
    expect(other).toMatchObject({ reason: 'refused', words: 'Bad token …' });
    expect(refusal('<html><body>403</body></html>').words).toBe('');
  });

  it('G2 G3: one agreement opens two services; the one left unticked is told alone', async () => {
    const own = { id: 'trame-own', secret: 's' };
    const door = toolDoor({
      ...options,
      local: true,
      clients: [
        { address: `${base}/mcp`, ...own, scope: 'mail.read mail.write' },
        { address: `${base}/mcp?b`, ...own, scope: 'people.read' },
      ],
    });
    const [a, b] = [link(), link({ id: '2', address: `${base}/mcp?b` })];
    const url = new URL((await door.begin(a, 's', [b.address]))!);
    expect(url.searchParams.get('scope')).toBe('mail.read mail.write people.read');
    // Tied to no single address: the same access serves both.
    expect(url.searchParams.get('resource')).toBeNull();
    live = 'token-both';
    scope = 'mail.read people.read';
    await door.finish(a, new URLSearchParams({ code: 'c', state: 's' }));
    await door.share(a, b);
    expect(await door.actions(a)).toHaveLength(2);
    expect(await door.actions(b)).toHaveLength(2);
    // Each renews by itself.
    live = 'gone';
    expect((await door.call(b, 'send', {})).text).toBe('did send');
    scope = 'mail.read';
    await door.finish(a, new URLSearchParams({ code: 'c', state: 's' }));
    await door.share(a, b);
    await expect(door.actions(b)).rejects.toMatchObject({ reason: 'not_allowed' });
    expect(await door.actions(a)).toHaveLength(2);
    scope = '';
  });

  it('C5: a web API answers under its address only, with its key', async () => {
    const door = toolDoor({ ...options, local: true });
    const api = link({ kind: 'api', auth: 'key', address: `${base}/v1/`, secrets: { key: 'k' } });
    expect((await door.actions(api)).map((a) => [a.name, a.reads])).toEqual([
      ['read', true],
      ['write', false],
    ]);
    const read = await door.call(api, 'read', { path: '/items', query: { q: 'é' } });
    expect(read.text).toContain('"path":"/v1/items"');
    for (const path of ['../../admin', 'https://elsewhere.test/'])
      await expect(door.call(api, 'read', { path })).rejects.toMatchObject({
        reason: 'address_refused',
      });
    expect(() => apiAddress('https://a.test/v1/', '../../admin', null)).toThrow();
    await expect(
      door.actions(
        link({ kind: 'api', auth: 'key', address: `${base}/v1/`, secrets: { key: 'no' } }),
      ),
    ).rejects.toMatchObject({ reason: 'refused' });
  });

  it('C6: nothing inside a network, nothing in the clear', async () => {
    const door = toolDoor(options);
    for (const address of [
      `${base}/mcp`,
      'https://127.0.0.1/mcp',
      'https://localhost/mcp',
      'https://[::1]/mcp',
      'https://169.254.169.254/latest',
      'http://example.com/mcp',
    ])
      await expect(door.actions(link({ address, auth: 'none' })), address).rejects.toMatchObject({
        reason: 'address_refused',
      });
    expect(['10.1.2.3', '::ffff:192.168.1.1', 'fd00::1', '100.64.0.1'].every(isInside)).toBe(true);
    expect(isInside('1.1.1.1')).toBe(false);
  });
});

describe('outside pictures (spec 055)', () => {
  it('takes only what is a picture, whatever the site says of it', async () => {
    const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
    expect(pictureKind(bytes('\u0089PNG....'))).toBe('image/png');
    expect(pictureKind(bytes('<svg xmlns='))).toBeNull();
    expect(pictureKind(bytes('<html>'))).toBeNull();
    // A page, then an address inside a network.
    expect(await pictureOpener({ local: true })(`${base}/`)).toBeNull();
    await expect(pictureOpener()('https://127.0.0.1/a.png')).rejects.toThrow('inside a network');
  });
});

describe('a page to preview (spec 087)', () => {
  it('A8: reads its top in its own letters, and never an address inside a network', async () => {
    const page = await pageOpener({ local: true })(`${base}/page`);
    expect(page!.html).toContain('<title>été</title>');
    expect(page!.html.length).toBeLessThan(700_000);
    expect(await pageOpener({ local: true })(`${base}/v1/x`)).toBeNull();
    await expect(pageOpener()(`${base}/page`)).rejects.toThrow();
    await expect(pageOpener()('https://127.0.0.1/')).rejects.toMatchObject({
      reason: 'address_refused',
    });
  });
});
