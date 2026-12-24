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
export { pictureKind, pictureOpener } from './picture.ts';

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
  clients?: { address: string; id: string; secret: string; scope?: string }[];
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
          url.searchParams.set('prompt', 'consent');
        }
        sendTo(url.href);
      },
      saveCodeVerifier: (verifier) => keep({ verifier }),
      codeVerifier: () => kept.verifier ?? '',
      saveDiscoveryState: (discovery) => keep({ discovery }),
      discoveryState: () => kept.discovery as never,
    };
  }

  async function withClient<T>(link: Link, use: (client: Client) => Promise<T>): Promise<T> {
    const { key, header } = link.secrets;
    if (link.auth === 'oauth' && !(link.secrets.signIn as Kept | undefined)?.tokens)
      throw new DoorError('sign_in');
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

    async begin(link: Link, state: string): Promise<string | null> {
      let sendTo: string | null = null;
      // A new sign-in starts clean: an old, refused one must not come back.
      const { client } = (link.secrets.signIn ?? {}) as Kept;
      link.secrets = { ...link.secrets, signIn: client ? { client } : {} };
      const own = ownClient(link.address);
      try {
        const result = await auth(
          provider(link, state, (url) => (sendTo = url)),
          { serverUrl: link.address, fetchFn, ...(own?.scope ? { scope: own.scope } : {}) },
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
  };
}

function doorError(error: unknown): DoorError {
  for (let e = error as { cause?: unknown } | undefined; e; e = e.cause as typeof e)
    if (e instanceof DoorError) return e;
  if (error instanceof UnauthorizedError) return new DoorError('sign_in');
  const said = error instanceof Error ? error.message : '';
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 401 || status === 403) return new DoorError('refused', said);
  // It answered, but not as a tool does: a web page, a redirect, a missing path.
  if (typeof status === 'number' && status < 500) return new DoorError('not_a_tool', said);
  if (/\b(401|403)\b|unauthori[sz]ed|forbidden/i.test(said)) return new DoorError('refused', said);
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
