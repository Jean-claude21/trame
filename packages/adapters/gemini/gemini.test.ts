import { afterEach, describe, expect, it, vi } from 'vitest';
import { GEMINI, geminiBrain } from './index.ts';

type Block = Record<string, unknown>;
const usage = {
  total_input_tokens: 1000,
  total_output_tokens: 10,
  total_thought_tokens: 40,
};
const events = (list: Block[]) =>
  new Response(list.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''));

function answering(...answers: Response[]) {
  const sent: { headers: Headers; body: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    sent.push({
      headers: new Headers(init.headers),
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
    });
    return answers.shift()!;
  });
  return sent;
}
const made = geminiBrain({ apiKey: 'key-1', model: 'm', price: { input: 1.5, output: 7.5 } });
const tools = [{ name: 'find', description: 'Finds', schema: { type: 'object' } }];
const hello = { kind: 'said', who: 'person', text: 'Bonjour' } as const;
const gesture = (status: string) =>
  events([
    { event_type: 'step.start', index: 0, step: { type: 'thought' } },
    {
      event_type: 'step.delta',
      index: 0,
      delta: { type: 'thought_signature', signature: 'sig' },
    },
    {
      event_type: 'step.start',
      index: 1,
      step: { type: 'function_call', id: 'c1', name: 'find', arguments: {} },
    },
    { event_type: 'step.delta', index: 1, delta: { type: 'arguments_delta', arguments: '{"q":' } },
    { event_type: 'step.delta', index: 1, delta: { type: 'arguments_delta', arguments: '"v"}' } },
    { event_type: 'interaction.completed', interaction: { status, usage } },
  ]);

describe('Gemini with a person’s own key (spec 089)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('O10: makes a gesture and is given back what it thought', async () => {
    const sent = answering(
      gesture('requires_action'),
      events([
        { event_type: 'step.start', index: 0, step: { type: 'model_output' } },
        { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'Trou' } },
        { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'vé.' } },
        { event_type: 'interaction.completed', interaction: { status: 'completed', usage } },
      ]),
    );
    const one = await made.think({ instructions: 'Aide.', items: [hello], tools, cacheKey: 'k' });
    expect(one.calls).toEqual([{ id: 'c1', name: 'find', args: { q: 'v' } }]);
    expect(one.cost).toBe(1000 * 1.5 + 50 * 7.5);
    expect(sent[0]!.headers.get('x-goog-api-key')).toBe('key-1');
    expect(sent[0]!.body).toMatchObject({ store: false, system_instruction: 'Aide.' });

    const heard: string[] = [];
    const two = await made.think({
      instructions: 'Aide.',
      items: [
        hello,
        ...one.kept.map((item) => ({ kind: 'kept' as const, item })),
        { kind: 'result', id: 'c1', text: '1 vélo' },
      ],
      tools,
      quiet: true,
      cacheKey: 'k',
      onText: (d) => heard.push(d),
    });
    expect(two.text).toBe('Trouvé.');
    expect(heard).toEqual(['Trou', 'vé.']);
    expect(sent[1]!.body).toMatchObject({
      generation_config: { tool_choice: 'none' },
      input: [
        { type: 'user_input' },
        { type: 'thought', signature: 'sig' },
        { type: 'function_call', arguments: { q: 'v' } },
        { type: 'function_result', name: 'find', call_id: 'c1' },
      ],
    });
  });

  it('a gesture cut in the middle is not made, nor an answer that stops short', async () => {
    const ask = { instructions: '', items: [hello], tools, cacheKey: 'k' };
    answering(gesture('incomplete'), events([]));
    const cut = await made.think(ask);
    expect(cut.calls).toEqual([]);
    expect(cut.kept).toHaveLength(1);
    await expect(made.think(ask)).rejects.toMatchObject({ status: 502 });
  });

  it('O6: a wrong key is told apart from a wrong request', async () => {
    const ask = { instructions: '', items: [hello], tools: [], cacheKey: 'k' };
    answering(
      new Response('{"reason":"API_KEY_INVALID"}', { status: 400 }),
      new Response('{}', { status: 400 }),
    );
    await expect(made.think(ask)).rejects.toMatchObject({ status: 401 });
    await expect(made.think(ask)).rejects.toMatchObject({ status: 400 });
  });

  it('searches, counts each search, and names a site once', async () => {
    const cite = (url: string, title: string) => ({ type: 'url_citation', url, title });
    answering(
      Response.json({
        steps: [
          {
            type: 'model_output',
            content: [
              {
                type: 'text',
                text: 'Oui.',
                annotations: [cite('https://a/1', 'a.fr'), cite('https://a/2', 'a.fr')],
              },
            ],
          },
        ],
        usage: { ...usage, grounding_tool_count: [{ type: 'google_search', count: 2 }] },
      }),
    );
    expect(await made.search({ question: 'Q', locale: 'fr' })).toEqual({
      text: 'Oui.',
      sources: [{ url: 'https://a/1', title: 'a.fr' }],
      cost: 1000 * 1.5 + 50 * 7.5 + 28_000,
    });
  });

  it('offers models that each make a brain', () => {
    for (const { id } of GEMINI.models) expect(GEMINI.brain('k', id).think).toBeTypeOf('function');
  });
});
