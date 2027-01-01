/** Structural copies of the assistant feature's shapes: an adapter imports no feature. */
interface Tool {
  name: string;
  description: string;
  schema: Record<string, unknown>;
}
type Item =
  | { kind: 'said'; who: 'person' | 'trame'; text: string }
  /** What the model gave back, handed over again as it is. */
  | { kind: 'kept'; item: unknown }
  | { kind: 'result'; id: string; text: string };
interface Ask {
  instructions: string;
  items: Item[];
  tools: Tool[];
  /** Only words this time: the tools stay told, so the beginning is still the one read before. */
  quiet?: boolean | undefined;
  /** Groups the calls that share a beginning, so it is read once. */
  cacheKey: string;
  onText?: ((delta: string) => void) | undefined;
  signal?: AbortSignal | undefined;
}
interface Thought {
  text: string;
  calls: { id: string; name: string; args: Record<string, unknown> }[];
  kept: unknown[];
  cost: number;
}

/** What the internet answers to one question. */
interface Found {
  text: string;
  sources: { url: string; title: string }[];
  cost: number;
}
/** What is kept to be read again costs a quarter more the first time. */
const KEEPING = 1.25;

/** What the same words cost when read again, in dollars per million. */
const REREAD: Record<string, number> = {
  'gpt-6.2-sol': 0.1,
  'gpt-6.1-terra': 0.05,
  'gpt-6-luna': 0.01,
};

/** One search, in millionths of a dollar, beside the words it brings back. */
const SEARCH_COST = 10_000;

export interface BrainOptions {
  apiKey: string;
  model: string;
  /** Dollars per million tokens. */
  price: { input: number; output: number; reread?: number | undefined };
  /** One search, in the money of the price; a cent of a dollar unless said. */
  search?: number;
  endpoint?: string;
}

/** What a person may choose with their own key; prices in dollars per million tokens. */
export const OPENAI = {
  id: 'openai',
  name: 'OpenAI',
  keys: 'https://platform.openai.com/api-keys',
  models: [
    { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', input: 2, output: 10 },
    { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra', input: 1, output: 5 },
    { id: 'gpt-6-luna', name: 'GPT-6 Luna', input: 0.1, output: 0.5 },
  ],
  brain(apiKey: string, { id, input, output }: { id: string; input: number; output: number }) {
    return openaiBrain({ apiKey, model: id, price: { input, output, reread: REREAD[id] } });
  },
};

/** A refusal of the model's service; its words stay in the logs, never on a screen. */
export class BrainError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'BrainError';
  }
}

interface Usage {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
}
interface OutputItem {
  type: string;
  call_id?: string;
  name?: string;
  arguments?: string;
}

export function openaiBrain({ apiKey, model, price, search, endpoint }: BrainOptions) {
  const url = endpoint ?? 'https://api.openai.com/v1/responses';
  /** In millionths of a dollar. */
  const costOf = (u: Usage | undefined) => {
    const all = u?.input_tokens ?? 0;
    const { cached_tokens: again = 0, cache_write_tokens: kept = 0 } =
      (price.reread === undefined ? undefined : u?.input_tokens_details) ?? {};
    const read = (all - again) * price.input + again * (price.reread ?? 0);
    return Math.ceil(
      read + kept * price.input * (KEEPING - 1) + (u?.output_tokens ?? 0) * price.output,
    );
  };

  /** Too many at the same instant: the other side says how long, often a fraction of a second. */
  async function patient<T>(work: () => Promise<T>, begun: () => boolean): Promise<T> {
    for (let left = 4; ; left--)
      try {
        return await work();
      } catch (error) {
        const said = error instanceof BrainError ? error.message : '';
        if (!said.includes('rate_limit_exceeded') || !left || begun()) throw error;
        const [, amount, unit] = /try again in ([\d.]+)(ms|s)/.exec(said) ?? [];
        const wait = Number(amount ?? 1) * (unit === 'ms' ? 1 : 1000);
        if (wait > 20_000) throw error;
        await new Promise((done) => setTimeout(done, wait + 200 + Math.random() * 800));
      }
  }

  async function post(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
    const limit = AbortSignal.timeout(120_000);
    const response = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      // Nothing is kept on the other side: the conversation lives in Trame.
      body: JSON.stringify({ model, store: false, ...body }),
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    });
    if (!response.ok) {
      const said = (await response.text()).slice(0, 500);
      // No credit left is said as too many requests.
      throw new BrainError(said.includes('insufficient_quota') ? 402 : response.status, said);
    }
    return response;
  }

  async function thinkOnce(ask: Ask): Promise<Thought> {
    const response = await post(
      {
        stream: true,
        instructions: ask.instructions,
        prompt_cache_key: ask.cacheKey,
        reasoning: { effort: 'low' },
        include: ['reasoning.encrypted_content'],
        max_output_tokens: 12_000,
        input: ask.items.map((i) =>
          i.kind === 'said'
            ? { role: i.who === 'person' ? 'user' : 'assistant', content: i.text }
            : i.kind === 'kept'
              ? i.item
              : { type: 'function_call_output', call_id: i.id, output: i.text },
        ),
        tools: ask.tools.map((t) => ({
          type: 'function',
          name: t.name,
          description: t.description,
          parameters: t.schema,
          strict: false,
        })),
        ...(ask.quiet && ask.tools.length ? { tool_choice: 'none' } : {}),
      },
      ask.signal,
    );
    const thought: Thought = { text: '', calls: [], kept: [], cost: 0 };
    for await (const event of events(response)) {
      switch (event.type) {
        case 'response.output_text.delta':
          thought.text += event.delta as string;
          ask.onText?.(event.delta as string);
          break;
        case 'response.output_item.done': {
          const item = event.item as OutputItem;
          thought.kept.push(item);
          if (item.type === 'function_call')
            thought.calls.push({
              id: item.call_id!,
              name: item.name!,
              args: parsed(item.arguments),
            });
          break;
        }
        case 'response.completed':
        case 'response.incomplete':
          thought.cost = costOf((event.response as { usage?: Usage }).usage);
          break;
        case 'response.failed':
        case 'error':
          throw new BrainError(502, JSON.stringify(event).slice(0, 500));
      }
    }
    return thought;
  }

  return {
    async think(ask: Ask): Promise<Thought> {
      let begun = false;
      return patient(
        () => thinkOnce({ ...ask, onText: (delta) => ((begun = true), ask.onText?.(delta)) }),
        () => begun,
      );
    },

    /** Looks one question up on the internet; nothing else is sent with it. */
    async search(ask: { question: string; locale: string }): Promise<Found> {
      const response = await patient(
        () =>
          post({
            instructions: `Answer from what you find on the internet, in ${ask.locale === 'fr' ? 'French' : 'English'}: the facts asked, with their dates and figures, in a few sentences. Say when sources disagree or when nothing sure was found.`,
            reasoning: { effort: 'low' },
            max_output_tokens: 4000,
            tools: [{ type: 'web_search', search_context_size: 'low' }],
            tool_choice: 'required',
            max_tool_calls: 3,
            input: ask.question,
          }),
        () => false,
      );
      const said = (await response.json()) as {
        usage?: Usage;
        output?: {
          type: string;
          content?: {
            text?: string;
            annotations?: { type: string; url?: string; title?: string }[];
          }[];
        }[];
      };
      const output = said.output ?? [];
      const parts = output.flatMap((o) => o.content ?? []);
      const sources = new Map<string, string>();
      for (const a of parts.flatMap((p) => p.annotations ?? [])) {
        const url = a.type === 'url_citation' ? pageOf(a.url) : null;
        if (url && !sources.has(url)) sources.set(url, a.title?.slice(0, 300) || url);
      }
      return {
        text: parts
          .map((p) => p.text ?? '')
          .join('\n')
          .trim(),
        sources: [...sources].map(([url, title]) => ({ url, title })),
        cost:
          costOf(said.usage) +
          output.filter((o) => o.type === 'web_search_call').length *
            (search === undefined ? SEARCH_COST : search * 1e6),
      };
    },

    /** Reads a picture or a scanned document: what is written there, and what it shows. */
    async look(ask: {
      bytes: Uint8Array;
      mime: string;
      name: string;
      question: string;
    }): Promise<{ text: string; cost: number }> {
      const data = `data:${ask.mime};base64,${Buffer.from(ask.bytes).toString('base64')}`;
      const response = await patient(
        () =>
          post({
            max_output_tokens: 6000,
            input: [
              {
                role: 'user',
                content: [
                  ask.mime.startsWith('image/')
                    ? { type: 'input_image', image_url: data }
                    : { type: 'input_file', filename: ask.name, file_data: data },
                  { type: 'input_text', text: ask.question },
                ],
              },
            ],
          }),
        () => false,
      );
      const said = (await response.json()) as {
        usage?: Usage;
        output?: { type: string; content?: { type: string; text?: string }[] }[];
      };
      return {
        text: (said.output ?? [])
          .flatMap((o) => o.content ?? [])
          .map((c) => c.text ?? '')
          .join('\n')
          .trim(),
        cost: costOf(said.usage),
      };
    },
  };
}

/** A page's own address, without what follows the visitor. */
function pageOf(address: string | undefined): string | null {
  try {
    const url = new URL(address ?? '');
    if (!/^https?:$/.test(url.protocol)) return null;
    for (const key of [...url.searchParams.keys()])
      if (key.startsWith('utm_')) url.searchParams.delete(key);
    return url.toString();
  } catch {
    return null;
  }
}

function parsed(args: string | undefined): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(args || '{}');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Server-sent events of a response, one object each. */
async function* events(response: Response): AsyncGenerator<Record<string, unknown>> {
  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    rest += decoder.decode(chunk, { stream: true });
    const parts = rest.split(/\r?\n\r?\n/);
    rest = parts.pop() ?? '';
    for (const part of parts) {
      const data = part
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .join('');
      if (data && data !== '[DONE]') yield JSON.parse(data) as Record<string, unknown>;
    }
  }
}
