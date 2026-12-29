import Anthropic from '@anthropic-ai/sdk';

/** Structural copies of the assistant feature's shapes: an adapter imports no feature. */
type Item =
  | { kind: 'said'; who: 'person' | 'trame'; text: string }
  | { kind: 'kept'; item: unknown }
  | { kind: 'result'; id: string; text: string };
interface Ask {
  instructions: string;
  items: Item[];
  tools: { name: string; description: string; schema: Record<string, unknown> }[];
  /** Only words this time: the tools stay told, so that what was thought before stays valid. */
  quiet?: boolean | undefined;
  cacheKey: string;
  onText?: ((delta: string) => void) | undefined;
  signal?: AbortSignal | undefined;
}

type Beta = Anthropic.Beta.Messages.BetaMessage;
type Content = Anthropic.Beta.Messages.BetaContentBlockParam;
type Message = Anthropic.Beta.Messages.BetaMessageParam;

/** One search, in millionths of a dollar, beside the words it brings back. */
const SEARCH_COST = 10_000;
/** A search that pauses is taken up again so many times. */
const RESUMES = 3;
const PICTURES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const;

export interface BrainOptions {
  apiKey: string;
  model: string;
  /** Dollars per million tokens; `long` past so many tokens read. */
  price: {
    input: number;
    output: number;
    long?: { past: number; input: number; output: number };
  };
  /** Another model of theirs answers when this one declines. */
  fallback?: boolean;
  fetch?: typeof fetch;
}

/** What a person may choose with their own key; prices in dollars per million tokens. */
export const CLAUDE = {
  id: 'anthropic',
  name: 'Claude',
  keys: 'https://platform.claude.com/settings/keys',
  models: [
    { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', input: 4, output: 20 },
    { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', input: 2, output: 10 },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', input: 0.1, output: 0.5 },
  ],
  brain(apiKey: string, model: string) {
    const { input, output } = CLAUDE.models.find((m) => m.id === model)!;
    const small = model === 'claude-haiku-5-5';
    return claudeBrain({
      apiKey,
      model,
      price: {
        input,
        output,
        ...(small ? { long: { past: 100_000, input: 0.5, output: 2.5 } } : {}),
      },
      fallback: !small,
    });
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

export function claudeBrain({ apiKey, model, price, fallback, fetch }: BrainOptions) {
  // Its own key only: nothing is read from the server's environment.
  const client = new Anthropic({
    apiKey,
    authToken: null,
    timeout: 120_000,
    ...(fetch ? { fetch } : {}),
  });

  /** In millionths of a dollar; what is read again counts a tenth, never under the truth. */
  function costOf({ usage: u }: Beta): number {
    const written = u.cache_creation_input_tokens ?? 0;
    const again = u.cache_read_input_tokens ?? 0;
    const read = u.input_tokens + written + again;
    const at = price.long && read > price.long.past ? price.long : price;
    return Math.ceil(
      (u.input_tokens + written * 1.25 + again * 0.1) * at.input +
        u.output_tokens * at.output +
        (u.server_tool_use?.web_search_requests ?? 0) * SEARCH_COST,
    );
  }

  async function ask(
    body: Pick<Anthropic.Beta.Messages.MessageCreateParams, 'messages'> &
      Partial<
        Pick<Anthropic.Beta.Messages.MessageCreateParams, 'system' | 'tools' | 'tool_choice'>
      >,
    { onText, signal }: Pick<Ask, 'onText' | 'signal'> = {},
  ): Promise<Beta> {
    try {
      const stream = client.beta.messages.stream(
        {
          model,
          max_tokens: 16_000,
          output_config: { effort: 'medium' },
          cache_control: { type: 'ephemeral' },
          ...(fallback
            ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
            : {}),
          ...body,
        },
        signal ? { signal } : {},
      );
      if (onText) stream.on('text', (delta) => onText(delta));
      const message = await stream.finalMessage();
      if (message.stop_reason === 'refusal' && !wordsOf(message))
        throw new BrainError(422, 'declined');
      return message;
    } catch (error) {
      if (error instanceof Anthropic.APIError && error.status)
        // No credit left is said as a bad request.
        throw new BrainError(
          /credit balance/i.test(error.message) ? 402 : error.status,
          error.message.slice(0, 500),
        );
      throw error;
    }
  }

  return {
    async think({ instructions, items, tools, quiet, onText, signal }: Ask) {
      const message = await ask(
        {
          system: instructions,
          messages: messagesOf(items),
          ...(tools.length
            ? {
                tools: tools.map((t) => ({
                  name: t.name,
                  description: t.description,
                  input_schema: t.schema as Anthropic.Beta.Messages.BetaTool.InputSchema,
                })),
                ...(quiet ? { tool_choice: { type: 'none' as const } } : {}),
              }
            : {}),
        },
        { onText, signal },
      );
      // Cut in the middle, a gesture may hold half of what it says: it is not made.
      const whole = message.stop_reason === 'tool_use';
      return {
        text: wordsOf(message),
        calls: whole
          ? message.content.flatMap((b) =>
              b.type === 'tool_use'
                ? [{ id: b.id, name: b.name, args: (b.input ?? {}) as Record<string, unknown> }]
                : [],
            )
          : [],
        kept: message.content.filter(
          (b) => (whole || b.type !== 'tool_use') && (b.type !== 'text' || b.text.trim()),
        ) as unknown[],
        cost: costOf(message),
      };
    },

    /** Looks one question up on the internet; nothing else is sent with it. */
    async search({ question, locale }: { question: string; locale: string }) {
      const messages: Message[] = [{ role: 'user', content: question }];
      const sources = new Map<string, string>();
      let text = '';
      let cost = 0;
      for (let i = 0; i <= RESUMES; i++) {
        const message = await ask({
          system: `Search the internet, then answer from what you find, in ${locale === 'fr' ? 'French' : 'English'}: the facts asked, with their dates and figures, in a few sentences. Say when sources disagree or when nothing sure was found.`,
          messages,
          tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }],
        });
        cost += costOf(message);
        text += wordsOf(message);
        for (const block of message.content)
          for (const c of block.type === 'text' ? (block.citations ?? []) : [])
            if (c.type === 'web_search_result_location' && !sources.has(c.url))
              sources.set(c.url, c.title?.slice(0, 300) || c.url);
        if (message.stop_reason !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: message.content as Content[] });
      }
      return {
        text: text.trim(),
        sources: [...sources].map(([url, title]) => ({ url, title })),
        cost,
      };
    },

    /** Reads a picture or a scanned document: what is written there, and what it shows. */
    async look(file: { bytes: Uint8Array; mime: string; name: string; question: string }) {
      const data = Buffer.from(file.bytes).toString('base64');
      const picture = PICTURES.find((p) => p === file.mime);
      if (!picture && file.mime !== 'application/pdf')
        throw new BrainError(415, `cannot look at ${file.mime}`);
      const message = await ask({
        messages: [
          {
            role: 'user',
            content: [
              picture
                ? { type: 'image', source: { type: 'base64', media_type: picture, data } }
                : {
                    type: 'document',
                    source: { type: 'base64', media_type: 'application/pdf', data },
                  },
              { type: 'text', text: file.question },
            ],
          },
        ],
      });
      return { text: wordsOf(message).trim(), cost: costOf(message) };
    },
  };
}

const wordsOf = (message: Beta) =>
  message.content.map((b) => (b.type === 'text' ? b.text : '')).join('');

/** What was said, thought and done, as turns: the blocks of one answer go back together, unchanged. */
export function messagesOf(items: Item[]): Message[] {
  const messages: (Message & { content: Content[] })[] = [];
  let last = '';
  for (const i of items) {
    if (i.kind === 'said' && !i.text.trim()) continue;
    const role =
      i.kind === 'kept' || (i.kind === 'said' && i.who === 'trame') ? 'assistant' : 'user';
    // A conversation cut short may begin with an answer: a first turn is the person's.
    if (!messages.length && role === 'assistant') continue;
    const block: Content =
      i.kind === 'said'
        ? { type: 'text', text: i.text }
        : i.kind === 'kept'
          ? (i.item as Content)
          : { type: 'tool_result', tool_use_id: i.id, content: i.text || '(nothing)' };
    const open = messages.at(-1);
    if (open && open.role === role && last === i.kind && i.kind !== 'said')
      open.content.push(block);
    else messages.push({ role, content: [block] });
    last = i.kind;
  }
  return messages;
}
