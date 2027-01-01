import {
  auth,
  Client,
  StreamableHTTPClientTransport,
  UnauthorizedError,
  type OAuthClientProvider,
} from '@modelcontextprotocol/client';
import { DoorError, guardedFetch } from './address.ts';
import { apiActions, callApi } from './api.ts';

export { DoorError, guardedFetch, isInside } from './address.ts';
export { pageOpener, pictureKind, pictureOpener } from './picture.ts';

/** Structural copies of the tools feature's shapes: an adapter imports no feature. */
interface Secrets {
  header?: string | undefined;
  key?: string | undefined;
  signIn?: Record<string, unknown> | undefined;
}
export interface Link {
  id: string;
  kind: 'mcp' | 'api';
  address: string;
  auth: 'none' | 'key' | 'oauth';
  secrets: Secrets;
  save: (secrets: Secrets) => Promise<void>;
}
interface Kept {
  client?: unknown;
  tokens?: unknown;
  verifier?: string;
  discovery?: unknown;
}

export interface DoorOptions {
  /** Where a service sends the person back after they signed in. */
  redirectUri: string;
  /** The page that says who Trame is, shown by some services. */
  siteUrl: string;
  /** OAuth clients Trame brings itself, for the services that register none on the fly. */
  clients?: {
    address: string;
    id: string;
    secret: string;
    scope?: string;
    /** Where their provider renews an access, for what is read there without an assistant. */
    tokenAt?: string;
  }[];
  /** Development only: lets a tool live on this computer. */
  local?: boolean;
}

const CALL_MS = 90_000;

export function toolDoor(options: DoorOptions) {
  const fetchFn = guardedFetch({ local: options.local ?? false });
  const ownClient = (address: string) => options.clients?.find((c) => c.address === address);

  /** The sign-in as the official client wants it, kept in the tool's sealed secrets. */
  function provider(link: Link, state: string, sendTo: (url: string) => void): OAuthClientProvider {
    const kept = { ...link.secrets.signIn } as Kept;
    const own = ownClient(link.address);
    const keep = async (more: Kept) => {
      Object.assign(kept, more);
      link.secrets = { ...link.secrets, signIn: { ...kept } };
      await link.save(link.secrets);
    };
    return {
      redirectUrl: options.redirectUri,
      clientMetadata: {
        client_name: 'Trame',
        client_uri: options.siteUrl,
        redirect_uris: [options.redirectUri],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        ...(own?.scope ? { scope: own.scope } : {}),
      },
      state: () => state,
      clientInformation: () =>
        (own ? { client_id: own.id, client_secret: own.secret } : kept.client) as ReturnType<
          OAuthClientProvider['clientInformation']
        >,
      ...(own ? {} : { saveClientInformation: (client: unknown) => keep({ client }) }),
      tokens: () => kept.tokens as ReturnType<OAuthClientProvider['tokens']>,
      saveTokens: (tokens) => keep({ tokens }),
      redirectToAuthorization: (url) => {
        // Google gives a lasting access only when asked for it.
        if (own) {
          url.searchParams.set('access_type', 'offline');
          // The person may have several accounts there: they always say which one.
          url.searchParams.set('prompt', 'consent select_account');
        }
        sendTo(url.href);
      },
      saveCodeVerifier: (verifier) => keep({ verifier }),
      codeVerifier: () => kept.verifier ?? '',
      saveDiscoveryState: (discovery) => keep({ discovery }),
      discoveryState: () => kept.discovery as never,
      // One agreement may open several of its services: it is not tied to the first one's address.
      ...(own ? { validateResourceURL: async () => undefined } : {}),
    };
  }

  async function withClient<T>(link: Link, use: (client: Client) => Promise<T>): Promise<T> {
    const { key, header } = link.secrets;
    const kept = link.secrets.signIn as Kept | undefined;
    if (link.auth === 'oauth' && !kept?.tokens) throw new DoorError('sign_in');
    // The first scope is what the service cannot do without: unticked, it would open and do nothing.
    const [first] = ownClient(link.address)?.scope?.split(' ') ?? [];
    if (first && granted(kept?.tokens)?.includes(first) === false)
      throw new DoorError('not_allowed');
    const client = new Client({ name: 'Trame', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(link.address), {
      fetch: fetchFn,
      ...(link.auth === 'oauth' ? { authProvider: provider(link, '', () => undefined) } : {}),
      ...(key
        ? {
            requestInit: {
              headers: header ? { [header]: key } : { authorization: `Bearer ${key}` },
            },
          }
        : {}),
    });
    try {
      await client.connect(transport);
      return await use(client);
    } catch (error) {
      throw doorError(error);
    } finally {
      await client.close().catch(() => undefined);
    }
  }

  return {
    async actions(link: Link) {
      if (link.kind === 'api') {
        await callApi(fetchFn, link, 'read', { path: '' });
        return apiActions();
      }
      return withClient(link, async (client) => {
        const found = [];
        let cursor: string | undefined;
        do {
          const page = await client.listTools(cursor ? { cursor } : undefined);
          found.push(...page.tools);
          cursor = page.nextCursor;
        } while (cursor && found.length < 200);
        return found.map((t) => ({
          name: t.name,
          title: t.title ?? t.annotations?.title ?? t.name,
          description: (t.description ?? '').slice(0, 2000),
          schema: t.inputSchema as Record<string, unknown>,
          reads: t.annotations?.readOnlyHint === true,
        }));
      });
    },

    async call(link: Link, action: string, input: Record<string, unknown>) {
      if (link.kind === 'api') return callApi(fetchFn, link, action, input);
      return withClient(link, async (client) => {
        const result = await client.callTool(
          { name: action, arguments: input },
          { timeout: CALL_MS },
        );
        return { text: textOf(result), failed: result.isError === true };
      });
    },

    /** `also`: the addresses of the same provider this one agreement opens too. */
    async begin(link: Link, state: string, also: string[] = []): Promise<string | null> {
      let sendTo: string | null = null;
      // A new sign-in starts clean: an old, refused one must not come back.
      const { client } = (link.secrets.signIn ?? {}) as Kept;
      link.secrets = { ...link.secrets, signIn: client ? { client } : {} };
      const own = ownClient(link.address);
      const scope = [
        ...new Set([link.address, ...also].flatMap((a) => ownClient(a)?.scope?.split(' ') ?? [])),
      ].join(' ');
      try {
        const result = await auth(
          provider(link, state, (url) => (sendTo = url)),
          { serverUrl: link.address, fetchFn, ...(own && scope ? { scope } : {}) },
        );
        return result === 'AUTHORIZED' ? null : sendTo;
      } catch (error) {
        throw doorError(error);
      }
    },

    async finish(link: Link, answer: URLSearchParams): Promise<void> {
      const iss = answer.get('iss');
      try {
        await auth(
          provider(link, '', () => undefined),
          {
            serverUrl: link.address,
            fetchFn,
            authorizationCode: answer.get('code') ?? '',
            ...(iss ? { iss } : {}),
          },
        );
      } catch (error) {
        throw doorError(error);
      }
    },

    /** Another service of the same provider, opened by the agreement just given. */
    async share(from: Link, to: Link): Promise<void> {
      const { tokens } = (from.secrets.signIn ?? {}) as Kept;
      if (ownClient(from.address)?.id !== ownClient(to.address)?.id || !tokens) return;
      await to.save({ ...to.secrets, signIn: { tokens } });
    },

    /**
     * A living access to the provider itself, for what Trame reads there without an assistant (spec
     * 110). Only where the agreement was given to Trame's own client: elsewhere it is made out to the
     * assistant's address, and is not taken to another one.
     */
    async access(link: Link): Promise<{ token: string; expiresAt: number }> {
      const own = ownClient(link.address);
      const { tokens } = (link.secrets.signIn ?? {}) as {
        tokens?: { refresh_token?: string };
      };
      if (!own?.tokenAt || !tokens?.refresh_token) throw new DoorError('sign_in');
      const response = await fetchFn(own.tokenAt, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: tokens.refresh_token,
          client_id: own.id,
          client_secret: own.secret,
        }),
        signal: AbortSignal.timeout(15_000),
      }).catch((error: unknown) => {
        throw doorError(error);
      });
      const body = (await response.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
      };
      if (response.status >= 500) throw new DoorError('unreachable');
      if (!response.ok || !body.access_token) throw new DoorError('sign_in');
      return {
        token: body.access_token,
        expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
      };
    },

    /** Withdraws it at the service. Not one that several services share: it would close the others too. */
    async end(link: Link): Promise<void> {
      const kept = (link.secrets.signIn ?? {}) as Kept & {
        tokens?: { access_token?: string; refresh_token?: string };
        client?: { client_id?: string; client_secret?: string };
        discovery?: { authorizationServerMetadata?: { revocation_endpoint?: string } };
      };
      const where = kept.discovery?.authorizationServerMetadata?.revocation_endpoint;
      const token = kept.tokens?.refresh_token ?? kept.tokens?.access_token;
      if (!where || !token || ownClient(link.address)) return;
      await fetchFn(where, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          token,
          ...(kept.client?.client_id ? { client_id: kept.client.client_id } : {}),
          ...(kept.client?.client_secret ? { client_secret: kept.client.client_secret } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });
    },
  };
}

/** A refusal, told apart: the service is not switched on, an agreement is missing, or anything else. */
export function refusal(said: string): DoorError {
  const words = wordsOf(said);
  if (/SERVICE_DISABLED|has not been used in project|API .{0,80}is disabled/i.test(said))
    return new DoorError('service_off', said, words);
  if (/insufficient.{0,30}(scope|permission)|SCOPE_INSUFFICIENT/i.test(said))
    return new DoorError('not_allowed', said, words);
  return new DoorError('refused', said, words);
}

/** The sentence in a service's answer, without its wrapping; never anything that looks like a key. */
function wordsOf(said: string): string {
  const json = said.slice(said.search(/[[{]/));
  let text = said.replace(/^Error POSTing to endpoint:?\s*/i, '');
  try {
    const body = [JSON.parse(json)].flat()[0] as {
      error?: string | { message?: string };
      error_description?: string;
      message?: string;
    };
    const { error } = body;
    text =
      (typeof error === 'object' ? error.message : (body.error_description ?? error)) ??
      body.message ??
      text;
  } catch {
    if (/<html|<!doctype/i.test(text)) text = '';
  }
  return text
    .replace(/[A-Za-z0-9_.~+/-]{32,}={0,2}/g, (w) => (w.startsWith('//') ? w : '…'))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

/** What was agreed to, as the service wrote it down; null when it does not say. */
function granted(tokens: unknown): string[] | null {
  const scope = (tokens as { scope?: unknown } | undefined)?.scope;
  return typeof scope === 'string' && scope ? scope.split(' ') : null;
}

function doorError(error: unknown): DoorError {
  for (let e = error as { cause?: unknown } | undefined; e; e = e.cause as typeof e)
    if (e instanceof DoorError) return e;
  if (error instanceof UnauthorizedError) return new DoorError('sign_in');
  const said = error instanceof Error ? error.message : '';
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 401 || status === 403) return refusal(said);
  // It answered, but not as a tool does: a web page, a redirect, a missing path.
  if (typeof status === 'number' && status < 500) return new DoorError('not_a_tool', said);
  if (/\b(401|403)\b|unauthori[sz]ed|forbidden/i.test(said)) return refusal(said);
  if (/\b(404|405|406|415)\b|JSON|content type/i.test(said))
    return new DoorError('not_a_tool', said);
  return new DoorError('unreachable', said);
}

/** The words of an answer; what is not text is named, never dumped. */
function textOf(result: unknown): string {
  const { content, structuredContent } = result as {
    content?: { type: string; text?: string; uri?: string; resource?: { text?: string } }[];
    structuredContent?: unknown;
  };
  const words = (content ?? [])
    .map((c) => c.text ?? c.resource?.text ?? c.uri ?? `[${c.type}]`)
    .join('\n')
    .trim();
  return words || (structuredContent ? JSON.stringify(structuredContent) : '');
}
