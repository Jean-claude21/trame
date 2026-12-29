const HOME = 'https://treg.to';
/** What one call may cost at most, in millionths of a euro: a dollar is counted as a euro. */
const AT_MOST = 50_000;

export interface CatalogueOptions {
  /** Trame's own key. */
  key: string;
  fetch?: typeof fetch;
}
const ID = /^[a-z0-9_.-]{1,120}$/i;
const text = (what: string) => ({ type: 'string', description: what });

/** The parts of a search's result an AI chooses with: the rest is long and of no use to it. */
const useful = ({ id, name, summary, kind, method, cost, input }: Record<string, unknown>) => ({
  id,
  name,
  summary,
  kind,
  method,
  cost,
  input,
});

/** The outside catalogue as three actions: searching and reading are free, calling costs its price. */
export function catalogueClient({ key, fetch: open = fetch }: CatalogueOptions) {
  const get = async (path: string) => {
    const r = await open(`${HOME}${path}`, {
      headers: { 'x-treg-token': key },
      signal: AbortSignal.timeout(15_000),
    });
    const body = await r.text();
    return r.ok ? { body } : { refused: { text: `refused: ${r.status}`, failed: true } };
  };
  return {
    actions: () => [
      {
        name: 'catalog_search',
        title: 'Find a service',
        description:
          'Finds, in a catalogue of thousands of outside services (jobs, travel, companies, social networks, prices, news…), those that do what is asked. Gives their id, what they take and their price in dollars.',
        schema: {
          type: 'object',
          properties: {
            query: text('What is looked for, in English, in a few words.'),
            limit: { type: 'integer', minimum: 1, maximum: 10 },
          },
          required: ['query'],
        },
        reads: true,
      },
      {
        name: 'catalog_show',
        title: 'See a sample answer',
        description: 'A sample answer of one service of the catalogue: which parts its rows hold.',
        schema: { type: 'object', properties: { id: text('Its id.') }, required: ['id'] },
        reads: true,
      },
      {
        name: 'catalog_call',
        title: 'Call a service',
        description:
          'Calls one service of the catalogue found with catalog_search. Costs its own price, taken from the person’s services credit.',
        schema: {
          type: 'object',
          properties: {
            id: text('Its id.'),
            method: { type: 'string', enum: ['GET', 'POST'], description: 'As the search says.' },
            query: { type: 'object', description: 'Its queryParams.' },
            body: { type: 'object', description: 'Its body.' },
          },
          required: ['id'],
        },
        reads: false,
        upTo: AT_MOST,
      },
    ],
    async call(name: string, input: Record<string, unknown>) {
      try {
        if (name === 'catalog_search') {
          const limit = Math.min(10, Math.max(1, Number(input.limit) || 5));
          const q = encodeURIComponent(String(input.query ?? '').slice(0, 200));
          const { body, refused } = await get(`/catalog/search?q=${q}&limit=${limit}`);
          if (refused) return refused;
          const { results } = JSON.parse(body) as { results: Record<string, unknown>[] };
          return { text: JSON.stringify({ results: results.map(useful) }), failed: false };
        }
        const id = String(input.id ?? '');
        if (!ID.test(id)) return { text: 'refused: id', failed: true };
        if (name === 'catalog_show') {
          const { body, refused } = await get(`/catalog/examples/${id}`);
          return refused ?? { text: body, failed: false };
        }
        const post = input.method === 'POST' || (input.method !== 'GET' && Boolean(input.body));
        const query = new URLSearchParams(
          Object.entries((input.query ?? {}) as Record<string, unknown>).map(
            ([k, v]): [string, string] => [
              k,
              typeof v === 'object' ? JSON.stringify(v) : String(v),
            ],
          ),
        );
        const r = await open(`${HOME}/call/${id}${query.size ? `?${query}` : ''}`, {
          method: post ? 'POST' : 'GET',
          headers: {
            'x-treg-token': key,
            'x-treg-route-max-cost': String(AT_MOST / 1e6),
            ...(post ? { 'content-type': 'application/json' } : {}),
          },
          ...(post ? { body: JSON.stringify(input.body ?? {}) } : {}),
          signal: AbortSignal.timeout(60_000),
        });
        const body = await r.text();
        // It may have charged for an answer that is no success: its own header says it, not the status.
        const cost = Number(r.headers.get('x-treg-cost-micro')) || 0;
        return r.ok
          ? { text: body, failed: false, cost }
          : { text: `refused: ${r.status} ${body.slice(0, 300)}`, failed: true, cost };
      } catch {
        return { text: 'unreachable', failed: true };
      }
    },
  };
}
