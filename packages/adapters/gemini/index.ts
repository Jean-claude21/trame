/** Structural copies of the assistant feature's shapes: an adapter imports no feature. */
type Item =
  | { kind: 'said'; who: 'person' | 'trame'; text: string }
  | { kind: 'kept'; item: unknown }
  | { kind: 'result'; id: string; text: string };
interface Ask {
  instructions: string;
  items: Item[];
  tools: { name: string; description: string; schema: Record<string, unknown> }[];
  /** Only words this time: the tools stay told. */
  quiet?: boolean | undefined;
  cacheKey: string;
  onText?: ((delta: string) => void) | undefined;
  signal?: AbortSignal | undefined;
}

export interface BrainOptions {
  apiKey: string;
  model: string;
  /** Dollars per million tokens. */
  price: { input: number; output: number };
}

/** What a person may choose with their own key; prices in dollars per million tokens. */
export const GEMINI = {
  id: 'gemini',
  name: 'Gemini',
  keys: 'https://aistudio.google.com/apikey',
  models: [
    { id: 'gemini-helium', name: 'Gemini Helium', input: 1.5, output: 7.5 },
    { id: 'gemini-4-neon', name: 'Gemini 4 Neon', input: 3, output: 15 },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', input: 0.3, output: 2.5 },
  ],
  brain(apiKey: string, model: string) {
    const { input, output } = GEMINI.models.find((m) => m.id === model)!;
    return geminiBrain({ apiKey, model, price: { input, output } });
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
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_thought_tokens?: number;
  total_tool_use_tokens?: number;
  grounding_tool_count?: { count?: number }[];
}
interface Part {
  type: string;
  text?: string;
  annotations?: { type: string; url?: string; title?: string }[];
}
interface Step {
  type: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  content?: Part[];
  [other: string]: unknown;
}
interface Event {
  event_type: string;
  index?: number;
  step?: Step;
  delta?: { type: string; text?: string; arguments?: string; signature?: string };
  interaction?: { status?: string; usage?: Usage };
}

const URL_ = 'https://generativelanguage.googleapis.com/v1beta/interactions';
/** One search, in millionths of a dollar: the free ones of a month are not taken off. */
const SEARCH_COST = 14_000;

export function geminiBrain({ apiKey, model, price }: BrainOptions) {
  /** In millionths of a dollar. */
  const costOf = (u: Usage | undefined) =>
    Math.ceil(
      ((u?.total_input_tokens ?? 0) + (u?.total_tool_use_tokens ?? 0)) * price.input +
        ((u?.total_output_tokens ?? 0) + (u?.total_thought_tokens ?? 0)) * price.output +
        (u?.grounding_tool_count ?? []).reduce((n, t) => n + (t.count ?? 0), 0) * SEARCH_COST,
    );

  async function post(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
    const limit = AbortSignal.timeout(120_000);
    for (let left = 2; ; left--) {
      const response = await fetch(URL_, {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
        // Nothing is kept on the other side: the conversation lives in Trame.
        body: JSON.stringify({ model, store: false, ...body }),
        signal: signal ? AbortSignal.any([signal, limit]) : limit,
      });
      if (response.ok) return response;
      const said = (await response.text()).slice(0, 2000);
      // Too much at the same instant is worth another try; a spent allowance is not.
      if ([500, 503].includes(response.status) && left) {
        await new Promise((done) => setTimeout(done, 800 + Math.random() * 800));
        continue;
      }
      // A wrong key is said as a bad request.
      throw new BrainError(
        said.includes('API_KEY_INVALID') ? 401 : response.status,
        said.slice(0, 500),
      );
    }
  }

  const whole = async (body: Record<string, unknown>) => {
    const said = (await (await post(body)).json()) as { steps?: Step[]; usage?: Usage };
    const parts = (said.steps ?? [])
      .filter((s) => s.type === 'model_output')
      .flatMap((s) => s.content ?? []);
    return {
      parts,
      text: parts
        .map((p) => p.text ?? '')
        .join('')
        .trim(),
      cost: costOf(said.usage),
    };
  };

  return {
    async think({ instructions, items, tools, quiet, onText, signal }: Ask) {
      const response = await post(
        {
          stream: true,
          system_instruction: instructions,
          generation_config: {
            thinking_level: 'low',
            max_output_tokens: 12_000,
            ...(quiet && tools.length ? { tool_choice: 'none' } : {}),
          },
          input: stepsOf(items),
          ...(tools.length
            ? {
                tools: tools.map((t) => ({
                  type: 'function',
                  name: t.name,
                  description: t.description,
                  parameters: t.schema,
                })),
              }
            : {}),
        },
        signal,
      );
      const steps: Step[] = [];
      const args: string[] = [];
      let text = '';
      let cost = 0;
      let ended = '';
      for await (const event of events(response)) {
        const at = event.index ?? 0;
        if (event.event_type === 'step.start' && event.step) steps[at] = { ...event.step };
        else if (event.event_type === 'step.delta' && event.delta && steps[at]) {
          const { delta } = event;
          if (delta.type === 'text' && delta.text) {
            const step = steps[at];
            step.content ??= [];
            const open = step.content.at(-1);
            if (open?.type === 'text') open.text = (open.text ?? '') + delta.text;
            else step.content.push({ type: 'text', text: delta.text });
            text += delta.text;
            onText?.(delta.text);
          } else if (delta.type === 'arguments_delta')
            args[at] = (args[at] ?? '') + (delta.arguments ?? '');
          else if (delta.signature) steps[at].signature = delta.signature;
        } else if (event.event_type === 'interaction.completed') {
          ended = event.interaction?.status ?? '';
          cost = costOf(event.interaction?.usage);
        } else if (event.event_type === 'error')
          throw new BrainError(502, JSON.stringify(event).slice(0, 500));
      }
      if (!ended || ended === 'failed') throw new BrainError(502, `ended ${ended || 'too soon'}`);
      steps.forEach((step, at) => {
        if (args[at]) step.arguments = parsed(args[at]);
      });
      // Cut in the middle, a gesture may hold half of what it says: it is not made.
      const made = ended === 'requires_action';
      const kept = steps.filter((s) => s && (made || s.type !== 'function_call'));
      return {
        text,
        calls: kept
          .filter((s) => s.type === 'function_call')
          .map((s) => ({ id: s.id!, name: s.name!, args: s.arguments ?? {} })),
        kept: kept as unknown[],
        cost,
      };
    },

    /** Looks one question up on the internet; nothing else is sent with it. */
    async search({ question, locale }: { question: string; locale: string }) {
      const { parts, text, cost } = await whole({
        system_instruction: `Search the internet, then answer from what you find, in ${locale === 'fr' ? 'French' : 'English'}: the facts asked, with their dates and figures, in a few sentences. Say when sources disagree or when nothing sure was found.`,
        generation_config: { thinking_level: 'low', max_output_tokens: 4000 },
        tools: [{ type: 'google_search' }],
        input: question,
      });
      const sources = new Map<string, string>();
      for (const a of parts.flatMap((p) => p.annotations ?? []))
        if (a.type === 'url_citation' && a.url && ![...sources.values()].includes(a.title ?? ''))
          sources.set(a.url, a.title?.slice(0, 300) || a.url);
      return { text, sources: [...sources].map(([url, title]) => ({ url, title })), cost };
    },

    /** Reads a picture or a scanned document: what is written there, and what it shows. */
    async look(file: { bytes: Uint8Array; mime: string; name: string; question: string }) {
      const { text, cost } = await whole({
        generation_config: { max_output_tokens: 6000 },
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: file.mime.startsWith('image/') ? 'image' : 'document',
                mime_type: file.mime,
                data: Buffer.from(file.bytes).toString('base64'),
              },
              { type: 'text', text: file.question },
            ],
          },
        ],
      });
      return { text, cost };
    },
  };
}

/** What was said, thought and done, step by step; a result names the gesture it answers. */
function stepsOf(items: Item[]): Step[] {
  const names = new Map<string, string>();
  return items.flatMap((i): Step[] => {
    if (i.kind === 'kept') {
      const step = i.item as Step;
      if (step.type === 'function_call') names.set(step.id!, step.name!);
      return [step];
    }
    const content = [{ type: 'text', text: i.text || '(nothing)' }];
    if (i.kind === 'result')
      return [
        {
          type: 'function_result',
          name: names.get(i.id) ?? '',
          call_id: i.id,
          result: content,
        },
      ];
    return i.text.trim()
      ? [{ type: i.who === 'person' ? 'user_input' : 'model_output', content }]
      : [];
  });
}

function parsed(args: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(args);
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Server-sent events of a response, one object each. */
async function* events(response: Response): AsyncGenerator<Event> {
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
      if (data && data !== '[DONE]') yield JSON.parse(data) as Event;
    }
  }
}
