import { afterEach, describe, expect, it, vi } from 'vitest';
import { anyService, chatBrain, readList, routed, ROUTERS } from './index.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- what was sent, read freely
type Body = Record<string, any>;
const sent: { url: string; body: Body }[] = [];
const events = (...all: unknown[]) =>
  new Response(all.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n', {
    headers: { 'content-type': 'text/event-stream' },
  });
const words = (content: string) => ({ choices: [{ delta: { content } }] });
/** Answers each call with the next one of the list. */
const answering = (...answers: (Response | (() => Response))[]) => {
  sent.length = 0;
  return (async (url: string, init?: RequestInit) => {
    sent.push({ url: String(url), body: init?.body ? JSON.parse(init.body as string) : {} });
    const next = answers.shift()!;
    return typeof next === 'function' ? next() : next;
  }) as unknown as typeof fetch;
};
const ask = { instructions: 'Be brief.', items: [], tools: [], cacheKey: 'k' };
const base = {
  apiKey: 'k',
  base: 'https://ai.test/v1',
  model: 'm',
  price: { input: 100, output: 400 },
};
const picture = { bytes: new Uint8Array([1]), mime: 'image/png', name: 'a.png', question: 'What?' };
afterEach(() => vi.unstubAllGlobals());

const rodium = ROUTERS.find((r) => r.id === 'rodiumai')!;
const line = (id: string, more: Body = {}, can: Body = {}) => ({
  id,
  rodiumai_display_name: id,
  rodiumai_provider: { name: 'Lab' },
  rodiumai_status: 'available',
  rodiumai_pricing: { input_per_1m: '79.2', output_per_1m: '395.7' },
  rodiumai_capabilities: {
    supports_tools: true,
    supports_vision: true,
    output_modalities: ['text'],
    ...can,
  },
  ...more,
});

describe('the common chat format (spec 091)', () => {
  it('R4: tells the words as they come, joins the pieces of a call, keeps the thinking', async () => {
    const call = (more: Body) => ({
      choices: [{ delta: { tool_calls: [{ index: 0, ...more }] } }],
    });
    const heard: string[] = [];
    const thought = await chatBrain({
      ...base,
      fetch: answering(
        events(
          { choices: [{ delta: { reasoning_details: [{ type: 'x', data: '1' }] } }] },
          words('Bon'),
          words('jour'),
          call({
            id: 'c1',
            extra_content: { sign: 's' },
            function: { name: 'add', arguments: '{"a"' },
          }),
          call({ function: { arguments: ':1}' } }),
          { choices: [], usage: { prompt_tokens: 1000, completion_tokens: 100 } },
        ),
      ),
    }).think({
      ...ask,
      items: [
        { kind: 'said', who: 'person', text: 'Hi' },
        { kind: 'kept', item: { role: 'assistant', content: null, tool_calls: [] } },
        { kind: 'result', id: 'c0', text: 'done' },
      ],
      tools: [{ name: 'add', description: 'd', schema: { type: 'object' } }],
      quiet: true,
      onText: (t) => heard.push(t),
    });
    expect(heard).toEqual(['Bon', 'jour']);
    expect(thought.calls).toEqual([{ id: 'c1', name: 'add', args: { a: 1 } }]);
    expect(thought.kept[0]).toMatchObject({
      content: 'Bonjour',
      tool_calls: [{ id: 'c1', type: 'function', extra_content: { sign: 's' } }],
      reasoning_details: [{ type: 'x', data: '1' }],
    });
    // 1000 at 100 and 100 at 400, per million.
    expect(thought.cost).toBe(140_000);
    expect(sent[0]!.url).toBe('https://ai.test/v1/chat/completions');
    expect(sent[0]!.body).toMatchObject({
      model: 'm',
      stream: true,
      tool_choice: 'none',
      max_tokens: 12000,
    });
    expect(sent[0]!.body.messages.map((m: Body) => m.role)).toEqual([
      'system',
      'user',
      'assistant',
      'tool',
    ]);
  });

  it('R4: an error in the middle of an answer is an error, and a lack of credit is said as one', async () => {
    const failing = (answer: Response) =>
      chatBrain({ ...base, fetch: answering(answer) }).think(ask);
    await expect(failing(events(words('Bon'), { error: { code: 402 } }))).rejects.toMatchObject({
      status: 402,
    });
    await expect(
      failing(new Response('{"code":"api_key_quota_exceeded"}', { status: 403 })),
    ).rejects.toMatchObject({ status: 402 });
    await expect(failing(new Response('no', { status: 401 }))).rejects.toMatchObject({
      status: 401,
    });
  });

  it('waits when asked to, and learns what a model wants from its refusals', async () => {
    const thought = await chatBrain({
      ...base,
      model: 'newer',
      fetch: answering(
        new Response('slow down', { status: 429, headers: { 'retry-after': '0' } }),
        new Response("use 'max_completion_tokens'", { status: 400 }),
        new Response("set 'reasoning_effort' to 'none'", { status: 400 }),
        events(words('OK')),
      ),
    }).think(ask);
    expect(thought.text).toBe('OK');
    expect(sent[3]!.body).toMatchObject({ max_completion_tokens: 12000, reasoning_effort: 'none' });
    expect(sent[3]!.body.max_tokens).toBeUndefined();
  });

  it('two calls at once both learn', async () => {
    const service = (async (_: string, init: RequestInit) =>
      (init.body as string).includes('max_completion_tokens')
        ? events(words('OK'))
        : new Response("use 'max_completion_tokens'", { status: 400 })) as unknown as typeof fetch;
    const brain = chatBrain({ ...base, model: 'both', fetch: service });
    const both = await Promise.all([brain.think(ask), brain.think(ask)]);
    expect(both.map((t) => t.text)).toEqual(['OK', 'OK']);
  });

  it('R5: the cost is what the service says, else the tokens, else what was sent; never nothing', async () => {
    const cost = async (usage: Body | null, more: Body = {}) =>
      (
        await chatBrain({
          ...base,
          ...more,
          fetch: answering(events({ ...words('OK'), usage })),
        }).think(ask)
      ).cost;
    expect(await cost({ cost: 0.0021, prompt_tokens: 1 }, { saysCost: true })).toBe(2100);
    // Each part is rounded up to a tenth, as the bill does.
    expect(
      await cost(
        { prompt_tokens: 1200, completion_tokens: 400 },
        { price: { input: 1882.9, output: 7531.3 }, step: 0.1 },
      ),
    ).toBe(5_400_000);
    expect(await cost(null)).toBeGreaterThan(0);
  });
});

describe('the routers (spec 091)', () => {
  it('R1: proposes what can act and has a price, the first choice first', () => {
    const list = readList(rodium, [
      line('rodiumai/smart', { rodiumai_pricing: { input_per_1m: null, output_per_1m: null } }),
      line('lab/closed', { rodiumai_status: 'unavailable' }),
      line('lab/no-tools', {}, { supports_tools: false }),
      line('lab/speaks', {}, { output_modalities: ['text', 'audio'] }),
      line('lab/blind', {}, { supports_vision: false }),
      line('openai/gpt-6-luna'),
    ]);
    expect(list.map((m) => m.id)).toEqual(['openai/gpt-6-luna', 'lab/blind']);
    expect(list[1]).toMatchObject({ by: 'Lab', input: 79.2, output: 395.7, sees: false });
  });

  it('R7: what the model cannot do, the small one of the same router does with the same key', async () => {
    const list = () =>
      Response.json({
        data: [line('openai/gpt-6-luna'), line('lab/blind', {}, { supports_vision: false })],
      });
    const said = () =>
      Response.json({
        usage: { input_tokens: 1000, output_tokens: 0 },
        output: [
          { type: 'web_search_call' },
          { type: 'message', content: [{ type: 'output_text', text: 'seen' }] },
        ],
      });
    const router = routed(rodium, { fetch: answering(list()) });
    const [luna, blind] = await router.models();
    vi.stubGlobal('fetch', answering(said, said, said));
    expect((await router.brain('k', blind!).look(picture)).text).toBe('seen');
    await router.brain('k', luna!).look({ ...picture, mime: 'application/pdf' });
    const found = await router.brain('k', blind!).search({ question: 'q', locale: 'fr' });
    expect(sent.map((s) => [s.url, s.body.model])).toEqual(
      Array(3).fill(['https://api.rodiumai.io/v1/responses', 'openai/gpt-6-luna']),
    );
    // The search itself, in the money of the router, beside the tokens.
    expect(found.cost).toBe(10_079_200);
  });

  it('R7: a model that sees looks by itself', async () => {
    const fetch = answering(
      Response.json({ data: [line('openai/gpt-6-luna'), line('lab/sees')] }),
      Response.json({
        choices: [{ message: { content: ' a cat ' } }],
        usage: { prompt_tokens: 10, completion_tokens: 2 },
      }),
    );
    const router = routed(rodium, { fetch });
    const model = (await router.models()).find((m) => m.id === 'lab/sees')!;
    expect((await router.brain('k', model).look(picture)).text).toBe('a cat');
    expect(sent[1]).toMatchObject({
      url: 'https://api.rodiumai.io/v1/chat/completions',
      body: { model: 'lab/sees' },
    });
  });

  it('any other service answers at its address', async () => {
    const other = anyService({ fetch: answering(events(words('OK'))) });
    await other
      .brain('k', { id: 'x', name: 'x', input: 0, output: 0 }, 'https://mine.test/v1')
      .think(ask);
    expect(sent[0]!.url).toBe('https://mine.test/v1/chat/completions');
  });
});
