import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { MeResponse } from '@trame/contracts';

const API = () => process.env.TRAME_API_URL ?? 'http://127.0.0.1:8787';

/** The signed-in person, asked from the API with the browser's cookie; null when nobody is. */
export const getViewer = createServerFn({ method: 'GET' }).handler(
  async (): Promise<MeResponse | null> => {
    const cookie = getRequestHeader('cookie');
    if (!cookie?.includes('trame_session=')) return null;
    const response = await fetch(`${API()}/v1/me`, { headers: { cookie } });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error(`me: ${response.status}`);
    return (await response.json()) as MeResponse;
  },
);

/** A same-origin JSON write from the browser, through the console's relay to the API. */
export async function postJson(path: string, body: unknown = {}): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** The error code of a refused write, or `internal` when the answer carries none. */
export async function errorCode(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
  return body?.error?.code ?? 'internal';
}
