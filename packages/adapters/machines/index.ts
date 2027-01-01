type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.agent37.com/v1';
/** The port the program of the machine listens on. */
const PORT = 8000;

/** What a person's browser, or their computer, runs on (the browser's Machines, the computer's Computers). */
export function machines(options: {
  key: string;
  /** The image registered for it: see image.ts. */
  template?: string | undefined;
  /** What it is for, said on the machine itself. */
  name?: string;
  disk?: number;
  region?: string | undefined;
  /** The most one machine may cost in a month, in millionths of a dollar: a last resort. */
  monthlyCapMicros?: number | undefined;
  fetch?: Fetch;
}) {
  const name = options.name ?? 'trame-browser';
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const r = await http(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${options.key}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(90_000),
    });
    const text = await r.text();
    if (!r.ok) {
      // Their words may quote the request, the secret of the machine with it: only the number is kept.
      const error = new Error(`machines ${method} ${path.split('/')[1]}: ${r.status}`);
      throw Object.assign(error, { status: r.status });
    }
    return (text ? JSON.parse(text) : {}) as T;
  }
  const gone = (error: unknown) => (error as { status?: number }).status === 404;

  return {
    async make(ask: { secret: string; idleSeconds: number }): Promise<string> {
      const { id } = await call<{ id: string }>('/instances', 'POST', {
        template: options.template ?? name,
        type: 'vm',
        region: options.region ?? 'eu',
        resources: { cpu: 2, memory: 4, disk: options.disk ?? 4 },
        name,
        metadata: { app: 'trame' },
        env: { BOX_SECRET: ask.secret },
        mount_path: '/data',
        budget: { monthly_cap_micros: options.monthlyCapMicros ?? 3_000_000 },
        auto_sleep: true,
        idle_timeout_seconds: ask.idleSeconds,
      });
      return id;
    },
    /** One call to the program; a machine asleep wakes by it. */
    async speak(
      id: string,
      secret: string,
      path: string,
      body: unknown,
      signal: AbortSignal,
    ): Promise<{ status: number; body: unknown }> {
      const r = await http(`https://${id}.agent37.app${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          'x-agent37-key': options.key,
          authorization: `Bearer ${secret}`,
          'content-type': 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal,
      });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    /** Where the person's screen finds the live view, for a short time. */
    async viewAddress(id: string, seconds: number): Promise<string> {
      const { url } = await call<{ url: string }>(`/instances/${id}/signed-url`, 'POST', {
        port: PORT,
        ttl_seconds: Math.max(60, seconds),
        embed: true,
      });
      return new URL('/live', url).href.replace(/^http/, 'ws');
    },
    async state(id: string): Promise<'awake' | 'asleep' | 'gone'> {
      try {
        const { status } = await call<{ status: string }>(`/instances/${id}`);
        return status === 'sleeping' || status === 'stopped' ? 'asleep' : 'awake';
      } catch (error) {
        if (gone(error)) return 'gone';
        throw error;
      }
    },
    sleep: (id: string) => call(`/instances/${id}/sleep`, 'POST').then(() => undefined),
    async erase(id: string): Promise<void> {
      await call(`/instances/${id}`, 'DELETE').catch((error: unknown) => {
        if (!gone(error)) throw error;
      });
    },
  };
}
