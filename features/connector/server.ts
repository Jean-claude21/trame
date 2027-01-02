import { Hono, type Context } from 'hono';
import { requireSession, sameOrigin, type AccountEnv } from '@trame/accounts';
import { AppError, type Database } from '@trame/platform';
import {
  answerRequest,
  assistantOf,
  connectedAssistants,
  describeRequest,
  exchange,
  registerClient,
  revokeAssistant,
  setAssistant,
  startAuthorization,
} from './oauth.ts';
import { countCall, holderOfKey, KEY_PREFIX } from '@trame/access';
import { callTool, INSTRUCTIONS, toolsListed } from './tools.ts';
import type { ConnectorDeps, Person } from './person.ts';
import { screenResources } from './screens.ts';

export interface ConnectorRoutesOptions {
  deps: ConnectorDeps;
  /** The console's public address: the assistant reaches Trame there (same origin, relayed). */
  publicUrl: string;
}

const PROTOCOL = '2025-06-18';

/** Assistants may call from a browser: these routes answer any origin (bearer tokens, no cookie). */
function open(c: Context) {
  c.header('access-control-allow-origin', '*');
  c.header(
    'access-control-allow-headers',
    'authorization, content-type, mcp-protocol-version, mcp-session-id, accept',
  );
  c.header('access-control-allow-methods', 'GET, POST, OPTIONS');
  c.header('access-control-expose-headers', 'www-authenticate, mcp-session-id');
}

const refused = (text: string) => ({ content: [{ type: 'text', text }], isError: true });

/** What a token opens: a program's key (spec 016) or an assistant's sign-in, counted the same way. */
async function accessOf(
  db: Database,
  token: string,
): Promise<{
  person: Person;
  table: 'access_keys' | 'oauth_grants';
  id: string;
  paused: boolean;
  dailyLimit: number | null;
} | null> {
  if (token.startsWith(KEY_PREFIX)) {
    const held = await holderOfKey(db, token);
    if (!held) return null;
    const { key, account } = held;
    return {
      person: {
        ...account,
        client: key.name,
        access: 'edit',
        rights: key.rights,
        verify: key.verify,
        key: { id: key.id, spaceId: key.spaceId },
      },
      table: 'access_keys',
      id: key.id,
      paused: key.paused,
      dailyLimit: key.dailyLimit,
    };
  }
  const found = token ? await assistantOf(db, token) : null;
  if (!found) return null;
  const { grant, paused, dailyLimit, ...person } = found;
  return { person, table: 'oauth_grants', id: grant, paused, dailyLimit };
}

/** The connector: OAuth for the assistant, the MCP server, and the console's consent and list. */
export function connectorRoutes(options: ConnectorRoutesOptions): Hono<AccountEnv> {
  const { deps, publicUrl } = options;
  const app = new Hono<AccountEnv>();
  const base = publicUrl.replace(/\/$/, '');
  const db: Database = deps.db;
  const withLinks: ConnectorDeps = { ...deps, publicUrl: base };

  for (const path of ['/.well-known/*', '/oauth/register', '/oauth/token', '/mcp']) {
    app.use(path, async (c, next) => {
      open(c);
      if (c.req.method === 'OPTIONS') return c.body(null, 204);
      await next();
    });
  }

  const protectedResource = () => ({
    resource: `${base}/mcp`,
    authorization_servers: [base],
    bearer_methods_supported: ['header'],
  });
  app.get('/.well-known/oauth-protected-resource', (c) => c.json(protectedResource()));
  app.get('/.well-known/oauth-protected-resource/mcp', (c) => c.json(protectedResource()));
  app.get('/.well-known/oauth-authorization-server', (c) =>
    c.json({
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
    }),
  );

  app.post('/oauth/register', async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    try {
      return c.json(
        { ...(await registerClient(db, input)), token_endpoint_auth_method: 'none' },
        201,
      );
    } catch {
      return c.json({ error: 'invalid_client_metadata' }, 400);
    }
  });

  // The assistant sends the person here; the console shows the consent screen.
  app.get('/oauth/authorize', async (c) => {
    try {
      const id = await startAuthorization(db, Object.fromEntries(new URL(c.req.url).searchParams));
      return c.redirect(`${base}/connect?r=${id}`, 302);
    } catch (error) {
      return c.json({ error: error instanceof AppError ? error.code : 'invalid_request' }, 400);
    }
  });

  app.post('/oauth/token', async (c) => {
    const type = c.req.header('content-type') ?? '';
    const form = type.includes('application/json')
      ? ((await c.req.json().catch(() => ({}))) as Record<string, string>)
      : (Object.fromEntries(new URLSearchParams(await c.req.text())) as Record<string, string>);
    c.header('cache-control', 'no-store');
    try {
      return c.json(await exchange(db, form));
    } catch (error) {
      return c.json({ error: error instanceof AppError ? error.code : 'invalid_grant' }, 400);
    }
  });

  app.get('/mcp', (c) => c.body(null, 405));
  app.post('/mcp', async (c) => {
    const token = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const access = await accessOf(db, token);
    const person = access?.person;
    if (!person) {
      c.header(
        'www-authenticate',
        `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"`,
      );
      return c.json({ error: 'invalid_token' }, 401);
    }
    const msg = (await c.req.json().catch(() => null)) as {
      id?: number | string;
      method?: string;
      params?: { name?: string; arguments?: Record<string, unknown>; protocolVersion?: string };
    } | null;
    if (!msg || msg.id === undefined) return c.body(null, 202);
    const answer = (result: unknown) => c.json({ jsonrpc: '2.0', id: msg.id, result });
    switch (msg.method) {
      case 'initialize':
        return answer({
          protocolVersion: msg.params?.protocolVersion ?? PROTOCOL,
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: 'trame', title: 'Trame', version: '1' },
          instructions: INSTRUCTIONS,
        });
      case 'ping':
        return answer({});
      case 'resources/list':
        return answer({
          resources: screenResources().map(({ uri, name, mimeType }) => ({ uri, name, mimeType })),
        });
      case 'resources/read': {
        const wanted = String((msg.params as { uri?: unknown } | undefined)?.uri ?? '');
        const found = screenResources().find((r) => r.uri === wanted);
        if (!found)
          return c.json({
            jsonrpc: '2.0',
            id: msg.id,
            error: { code: -32602, message: 'unknown resource' },
          });
        return answer({ contents: [found] });
      }
      case 'tools/list':
        return answer({ tools: await toolsListed(withLinks, person) });
      case 'tools/call':
        if (access!.paused) return answer(refused(`${person.client} is paused in Trame.`));
        if (!(await countCall(db, access!.table, access!.id)))
          return answer(
            refused(`${person.client} reached its limit of ${access!.dailyLimit} calls today.`),
          );
        return answer(
          await callTool(
            withLinks,
            person,
            String(msg.params?.name ?? ''),
            msg.params?.arguments ?? {},
          ),
        );
      default:
        return c.json({
          jsonrpc: '2.0',
          id: msg.id,
          error: { code: -32601, message: 'unknown method' },
        });
    }
  });

  // The console: the consent screen and the list of connected assistants.
  app.use('/v1/oauth/*', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/assistants', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/assistants/*', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.get('/v1/oauth/requests/:id', async (c) =>
    c.json(await describeRequest(db, c.req.param('id'))),
  );
  app.post('/v1/oauth/requests/:id', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { approve?: unknown; access?: unknown };
    const redirect = await answerRequest(
      db,
      c.get('account'),
      c.req.param('id'),
      body.approve === true,
      body.access ?? 'edit',
    );
    return c.json({ redirect });
  });
  app.get('/v1/assistants', async (c) => {
    const list = await connectedAssistants(db, c.get('account').id);
    return c.json({
      assistants: list.map((a) => ({
        id: a.id,
        name: a.name,
        connectedAt: a.connectedAt.toISOString(),
        lastUsedAt: a.lastUsedAt?.toISOString() ?? null,
        access: a.access,
        rights: a.rights,
        verify: a.verify,
        outside: a.outside,
        dailyLimit: a.dailyLimit,
        usedToday: a.usedToday,
        paused: a.paused,
      })),
      url: `${base}/mcp`,
    });
  });
  app.post('/v1/assistants/:id', async (c) => {
    const body: unknown = await c.req.json().catch(() => ({}));
    await setAssistant(db, c.get('account'), c.req.param('id'), body);
    return c.json({ ok: true });
  });
  app.post('/v1/assistants/:id/revoke', async (c) => {
    await revokeAssistant(db, c.get('account'), c.req.param('id'));
    return c.json({ ok: true });
  });
  return app;
}
