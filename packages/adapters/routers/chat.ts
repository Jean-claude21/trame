import { BrainError } from '@trame/adapter-openai';

/** Structural copies of the assistant feature's shapes: an adapter imports no feature. */
type Item =
  | { kind: 'said'; who: 'person' | 'trame'; text: string }
  | { kind: 'kept'; item: unknown }
  | { kind: 'result'; id: string; text: string };
export interface Ask {
  instructions: string;
  items: Item[];
  tools: { name: string; description: string; schema: Record<string, unknown> }[];
  quiet?: boolean | undefined;
  cacheKey: string;
  onText?: ((delta: string) => void) | undefined;
  signal?: AbortSignal | undefined;
}
export interface Thought {
  text: string;
  calls: { id: string; name: string; args: Record<string, unknown> }[];
  kept: unknown[];
  cost: number;
}
export interface Look {
  bytes: Uint8Array;
  mime: string;
  name: string;
  question: string;
}

export interface ChatOptions {
  apiKey: string;
  /** Where the service answers, without `/chat/completions`. */
  base: string;
  model: string;
  /** Per million tokens, in the money of the service. */
  price: { input: number; output: number };
  /** Each part of a bill is rounded up to this much of that money. */
  step?: number | undefined;
  /** The service says itself what an answer cost. */
  saysCost?: boolean | undefined;
  fetch?: typeof fetch | undefined;
}

interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  cost?: number;
}
interface Call {
  index?: number;
  id?: string;
  function?: { name?: string; arguments?: string };
  [more: string]: unknown;
}
interface Delta {
  content?: string | null;
  tool_calls?: Call[] | null;
  reasoning_content?: string | null;
  reasoning_details?: unknown[] | null;
}
interface Chunk {
  error?: { code?: number | string; message?: string };
  usage?: Usage | null;
  choices?: { delta?: Delta; message?: Delta; error?: { code?: number | string } }[];
}

const MAX_WAIT = 20_000;
/** What a model turned out to want, learnt from its refusals: each is asked once. */
const HABITS = {
  /** The newer name of the length limit. */
  max_completion_tokens: /max_completion_tokens/,
  /** No thinking beside tools, in this format. */
  reasoning_effort: /reasoning_effort/,
};
type Habit = keyof typeof HABITS;
const learnt = new Map<string, Set<Habit>>();

export function chatBrain(options: ChatOptions) {
  const { apiKey, base, model, price, step, saysCost } = options;
  const send = options.fetch ?? fetch;
  const part = (tokens: number, each: number) => {
    const cost = (tokens * each) / 1e6;
    return step ? Math.ceil(cost / step - 1e-9) * step : cost;
  };
  /** In millionths of the service's money; without a count, what was sent and said is measured. */
  function costOf(usage: Usage | null | undefined, sent: number, said: number): number {
    if (saysCost && typeof usage?.cost === 'number') return Math.ceil(usage.cost * 1e6);
    const read = usage?.prompt_tokens ?? Math.ceil(sent / 3);
    const written = usage?.completion_tokens ?? Math.ceil(said / 3);
    return Math.ceil((part(read, price.input) + part(written, price.output)) * 1e6);
  }

  async function post(body: Record<string, unknown>, max: number, signal?: AbortSignal) {
    const place = `${base} ${model}`;
    const habits = learnt.get(place) ?? new Set<Habit>();
    learnt.set(place, habits);
    for (let left = 4; ; left--) {
      // What this very call sent: another one may learn the same thing meanwhile.
      const used = new Set(habits);
      const limit = AbortSignal.timeout(120_000);
      const response = await send(`${base}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          ...body,
          [used.has('max_completion_tokens') ? 'max_completion_tokens' : 'max_tokens']: max,
          ...(used.has('reasoning_effort') ? { reasoning_effort: 'none' } : {}),
        }),
        signal: signal ? AbortSignal.any([signal, limit]) : limit,
      });
      if (response.ok) return response;
      const { status } = response;
      const said = (await response.text()).slice(0, 500);
      const habit = (Object.keys(HABITS) as Habit[]).find(
        (h) => !used.has(h) && HABITS[h].test(said),
      );
      if (status === 400 && habit) {
        habits.add(habit);
        continue;
      }
      // Nothing was answered yet, so asking again repeats nothing.
      const wait = Number(response.headers.get('retry-after') ?? 1) * 1000;
      if (left > 1 && (status === 429 || status >= 502) && wait <= MAX_WAIT) {
        await new Promise((done) => setTimeout(done, wait + Math.random() * 500));
        continue;
      }
      throw refusal(status, said);
    }
  }

  return {
    async think(ask: Ask): Promise<Thought> {
      const messages = [
        { role: 'system', content: ask.instructions },
        ...ask.items.map((i) =>
          i.kind === 'said'
            ? { role: i.who === 'person' ? 'user' : 'assistant', content: i.text }
            : i.kind === 'kept'
              ? i.item
              : { role: 'tool', tool_call_id: i.id, content: i.text },
        ),
      ];
      const tools = ask.tools.map(({ name, description, schema }) => ({
        type: 'function',
        function: { name, description, parameters: schema },
      }));
      const response = await post(
        {
          stream: true,
          stream_options: { include_usage: true },
          messages,
          ...(tools.length ? { tools, tool_choice: ask.quiet ? 'none' : 'auto' } : {}),
        },
        12_000,
        ask.signal,
      );
      let text = '';
      let thinking = '';
      let usage: Usage | null | undefined;
      const details: unknown[] = [];
      const calls: Call[] = [];
      for await (const chunk of chunks(response)) {
        const choice = chunk.choices?.[0];
        const wrong = chunk.error ?? choice?.error;
        if (wrong) throw refusal(Number(wrong.code) || 502, JSON.stringify(wrong).slice(0, 500));
        usage = chunk.usage ?? usage;
        // A service that does not tell its answer as it comes gives it whole.
        const delta = choice?.delta ?? choice?.message;
        if (delta?.content) {
          text += delta.content;
          ask.onText?.(delta.content);
        }
        thinking += delta?.reasoning_content ?? '';
        details.push(...(delta?.reasoning_details ?? []));
        for (const [at, piece] of (delta?.tool_calls ?? []).entries()) join(calls, piece, at);
      }
      const made = calls.filter((c) => c?.function?.name);
      for (const [at, call] of made.entries()) call.id ||= `call_${Date.now()}_${at}`;
      return {
        text,
        calls: made.map((c) => ({
          id: c.id!,
          name: c.function!.name!,
          args: parsed(c.function!.arguments),
        })),
        // Handed back as it came: some models refuse to go on without their own thinking.
        kept: [
          {
            role: 'assistant',
            content: text || (made.length ? null : ''),
            ...(made.length ? { tool_calls: made } : {}),
            ...(thinking ? { reasoning_content: thinking } : {}),
            ...(details.length ? { reasoning_details: details } : {}),
          },
        ],
        cost: costOf(
          usage,
          JSON.stringify([messages, tools]).length,
          text.length + thinking.length + JSON.stringify(made).length,
        ),
      };
    },

    async look(ask: Look): Promise<{ text: string; cost: number }> {
      const data = `data:${ask.mime};base64,${Buffer.from(ask.bytes).toString('base64')}`;
      const response = await post(
        {
          messages: [
            {
              role: 'user',
              content: [
                ask.mime.startsWith('image/')
                  ? { type: 'image_url', image_url: { url: data } }
                  : { type: 'file', file: { filename: ask.name, file_data: data } },
                { type: 'text', text: ask.question },
              ],
            },
          ],
        },
        6000,
      );
      const said = (await response.json()) as Chunk;
      const wrong = said.error ?? said.choices?.[0]?.error;
      if (wrong) throw refusal(Number(wrong.code) || 502, JSON.stringify(wrong).slice(0, 500));
      const text = said.choices?.[0]?.message?.content ?? '';
      return { text: text.trim(), cost: costOf(said.usage, 6000, text.length) };
    },
  };
}

/** A key's own quota is a matter of credit, not of a wrong key. */
const refusal = (status: number, said: string) =>
  new BrainError(
    status === 403 && /quota|insufficient|balance|credit/i.test(said) ? 402 : status,
    said,
  );

/** One piece of a tool call added to what came before; what is not known is kept too. */
function join(calls: Call[], piece: Call, at: number) {
  const { index = at, id, function: made, ...more } = piece;
  const call = (calls[index] ??= { type: 'function', function: { name: '', arguments: '' } });
  if (id) call.id = id;
  Object.assign(call, more);
  if (made?.name) call.function!.name = made.name;
  call.function!.arguments += made?.arguments ?? '';
}

function parsed(args: string | undefined): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(args || '{}');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The pieces of an answer told as it comes, or the whole of one that is not. */
async function* chunks(response: Response): AsyncGenerator<Chunk> {
  if (response.headers.get('content-type')?.includes('application/json')) {
    yield (await response.json()) as Chunk;
    return;
  }
  const decoder = new TextDecoder();
  let rest = '';
  const lines = function* (all: string[]) {
    for (const line of all) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (data && data !== '[DONE]') yield JSON.parse(data) as Chunk;
    }
  };
  for await (const bytes of response.body as unknown as AsyncIterable<Uint8Array>) {
    rest += decoder.decode(bytes, { stream: true });
    const all = rest.split(/\r?\n/);
    rest = all.pop() ?? '';
    yield* lines(all);
  }
  yield* lines([rest]);
}
