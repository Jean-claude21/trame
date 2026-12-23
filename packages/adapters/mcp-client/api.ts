import { DoorError } from './address.ts';

interface ApiLink {
  address: string;
  secrets: { header?: string | undefined; key?: string | undefined };
}

/** A web API without its own tools (spec 048): two actions, reading and writing, under its address. */
export function apiActions() {
  const path = {
    type: 'string',
    description: 'The path under the tool’s address, for example "items/42".',
  };
  const query = {
    type: 'object',
    description: 'What goes after the question mark.',
    additionalProperties: { type: ['string', 'number', 'boolean'] },
  };
  return [
    {
      name: 'read',
      title: 'Read',
      description: 'Reads one address of this API (GET).',
      schema: { type: 'object', properties: { path, query }, required: ['path'] },
      reads: true,
    },
    {
      name: 'write',
      title: 'Write',
      description:
        'Writes to one address of this API (POST, PUT, PATCH or DELETE) with a JSON body.',
      schema: {
        type: 'object',
        properties: {
          path,
          query,
          method: { type: 'string', enum: ['POST', 'PUT', 'PATCH', 'DELETE'] },
          body: { type: 'object', description: 'The JSON to send.' },
        },
        required: ['path', 'method'],
      },
      reads: false,
    },
  ];
}

/** The full address, which may never leave the one the person gave. */
export function apiAddress(base: string, path: string, query: unknown): URL {
  const root = new URL(base.endsWith('/') || base.includes('?') ? base : `${base}/`);
  const url = path ? new URL(path.replace(/^\/+/, ''), root) : new URL(base);
  const folder = root.pathname.replace(/[^/]*$/, '');
  if (path && (url.origin !== root.origin || !url.pathname.startsWith(folder)))
    throw new DoorError('address_refused', 'outside the tool’s address');
  if (query && typeof query === 'object')
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
  return url;
}

export async function callApi(
  send: typeof fetch,
  link: ApiLink,
  action: string,
  input: Record<string, unknown>,
): Promise<{ text: string; failed: boolean }> {
  const method = action === 'read' ? 'GET' : String(input.method ?? 'POST').toUpperCase();
  if (action !== 'read' && !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method))
    throw new DoorError('refused', 'method');
  const url = apiAddress(link.address, String(input.path ?? ''), input.query);
  const { key, header } = link.secrets;
  const body = method === 'GET' ? undefined : JSON.stringify(input.body ?? {});
  // A redirect would carry the key somewhere else: it is said, not followed.
  const response = await send(url, {
    method,
    redirect: 'manual',
    signal: AbortSignal.timeout(60_000),
    headers: {
      accept: 'application/json, text/*;q=0.8',
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(key ? (header ? { [header]: key } : { authorization: `Bearer ${key}` }) : {}),
    },
    ...(body ? { body } : {}),
  }).catch((error: unknown) => {
    throw error instanceof DoorError ? error : new DoorError('unreachable');
  });
  if (response.status === 401 || response.status === 403) throw new DoorError('refused');
  const type = response.headers.get('content-type') ?? '';
  const text = /json|text|xml/.test(type) ? await response.text() : `[${type || 'no content'}]`;
  return { text: `${response.status}\n${text}`, failed: !response.ok };
}
