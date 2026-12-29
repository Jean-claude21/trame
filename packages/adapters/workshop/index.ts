interface Described {
  name: string;
  title: string;
  description: string;
  input: Record<string, unknown>;
  gives: Record<string, string>;
  price: number;
}
export interface WorkshopOptions {
  url: string;
  token?: string | undefined;
  fetch?: typeof fetch;
}

/** The workshop's services as actions of a tool: what each takes, what its rows hold, its price. */
export function workshopClient({ url, token, fetch: open = fetch }: WorkshopOptions) {
  const base = url.replace(/\/$/, '');
  const headers = {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
  return {
    async actions() {
      const r = await open(`${base}/v1/services`, { headers, signal: AbortSignal.timeout(3000) });
      if (!r.ok) throw new Error(`the workshop answered ${r.status}`);
      const { services } = (await r.json()) as { services: Described[] };
      return services.map((s) => ({
        name: s.name,
        title: s.title,
        description: `${s.description} Answers { rows: [{ ${Object.entries(s.gives)
          .map(([key, what]) => `${key} (${what})`)
          .join(', ')} }] }.`,
        schema: s.input,
        reads: true,
        price: s.price,
      }));
    },
    /** `key` names this very call: asked twice, it works once. */
    async call(name: string, input: Record<string, unknown>, key: string) {
      try {
        const r = await open(`${base}/v1/services/${encodeURIComponent(name)}/runs`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ input, key }),
          // More than a run may last, with its wait for a place.
          signal: AbortSignal.timeout(60_000),
        });
        const text = await r.text();
        if (r.ok) return { text, failed: false, cost: 0 };
        const { error } = JSON.parse(text) as { error: { code: string; words: string } };
        return { text: [error.code, error.words].filter(Boolean).join(': '), failed: true };
      } catch {
        return { text: 'unreachable', failed: true };
      }
    },
  };
}
