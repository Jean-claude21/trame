import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';

const API = () => process.env.TRAME_API_URL ?? 'http://127.0.0.1:8787';

/** Whether « Continue with Google » works on this installation. */
export const readWaysIn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<{ identity: boolean }> => {
    const response = await fetch(`${API()}/auth/ways`).catch(() => null);
    return response?.ok ? ((await response.json()) as { identity: boolean }) : { identity: false };
  },
);

/** Who came back from Google and must still take a step; null when nobody waits. */
export const readArrival = createServerFn({ method: 'GET' }).handler(
  async (): Promise<{ email: string; name: string | null; known: boolean } | null> => {
    const cookie = getRequestHeader('cookie');
    if (!cookie?.includes('trame_arrival=')) return null;
    const response = await fetch(`${API()}/auth/identity/arrival`, { headers: { cookie } });
    return response.ok
      ? ((await response.json()) as { email: string; name: string | null; known: boolean })
      : null;
  },
);
