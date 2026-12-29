import { describe, expect, it } from 'vitest';
import { CLAUDE, claudeBrain, messagesOf } from './index.ts';

type Block = Record<string, unknown>;
const usage = {
  input_tokens: 100,
  cache_creation_input_tokens: 200,
  cache_read_input_tokens: 1000,
  output_tokens: 0,
};

/** An answer of the Messages API, as it is streamed. */
function streamed(blocks: Block[], stop_reason: string, more: Block = {}) {
  const events: Block[] = [
    {
      type: 'message_start',
      message: {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-6',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage,
      },
    },
  ];
  blocks.forEach((b, index) => {
    const at = (delta: Block) => ({ type: 'content_block_delta', index, delta });
    events.push(
      {
        type: 'content_block_start',
        index,
        content_block:
          b.type === 'text'
            ? { type: 'text', text: '' }
            : b.type === 'tool_use'
              ? { ...b, input: {} }
              : { type: 'thinking', thinking: '', signature: '' },
      },
      b.type === 'text'
        ? at({ type: 'text_delta', text: b.text })
        : b.type === 'tool_use'
          ? at({ type: 'input_json_delta', partial_json: JSON.stringify(b.input) })
          : at({ type: 'signature_delta', signature: b.signature }),
      { type: 'content_block_stop', index },
    );
  });
  events.push(
    {
      type: 'message_delta',
      delta: { stop_reason, stop_sequence: null },
      usage: { ...usage, output_tokens: 50, ...more },
    },
    { type: 'message_stop' },
  );
  return new Response(
    events.map((e) => `event: ${String(e.type)}\ndata: ${JSON.stringify(e)}\n\n`).join(''),
    { headers: { 'content-type': 'text/event-stream' } },
  );
}
const refused = (status: number, message: string) =>
  Response.json({ type: 'error', error: { type: 'x', message } }, { status });

function brain(...answers: Response[]) {
  const sent: { headers: Headers; body: Record<string, unknown> }[] = [];
  const made = claudeBrain({
    apiKey: 'key-1',
    model: 'claude-opus-5-6',
    price: { input: 4, output: 20 },
    fallback: true,
    fetch: async (_url, init) => {
      sent.push({
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return answers.shift()!;
    },
  });
  return { made, sent };
}
const tools = [{ name: 'find', description: 'Finds', schema: { type: 'object' } }];
const hello = { kind: 'said', who: 'person', text: 'Bonjour' } as const;

describe('Claude with a person’s own key (spec 089)', () => {
  it('O11: thinks, makes a gesture, and is given back what it thought, unchanged', async () => {
    const thought = { type: 'thinking', thinking: '', signature: 'sig' };
    const gesture = { type: 'tool_use', id: 't1', name: 'find', input: { q: 'vélo' } };
    const { made, sent } = brain(
      streamed([thought, { type: 'text', text: 'Je cherche.' }, gesture], 'tool_use'),
      streamed([{ type: 'text', text: 'Trouvé.' }], 'end_turn'),
    );
    const heard: string[] = [];
    const one = await made.think({
      instructions: 'Aide.',
      items: [hello],
      tools,
      cacheKey: 'k',
      onText: (d) => heard.push(d),
    });
    expect(one.calls).toEqual([{ id: 't1', name: 'find', args: { q: 'vélo' } }]);
    expect(heard.join('')).toBe('Je cherche.');
    // 100 read + 200 written × 1.25 + 1000 read again × 0.1, then 50 written.
    expect(one.cost).toBe((100 + 250 + 100) * 4 + 50 * 20);
    expect(sent[0]!.headers.get('authorization')).toBe('Bearer key-1');
    expect(sent[0]!.headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(sent[0]!.body).toMatchObject({ system: 'Aide.', fallbacks: 'default' });
    expect(sent[0]!.body.tool_choice).toBeUndefined();

    const two = await made.think({
      instructions: 'Aide.',
      items: [
        hello,
        ...one.kept.map((item) => ({ kind: 'kept' as const, item })),
        { kind: 'result', id: 't1', text: '1 vélo' },
      ],
      tools,
      quiet: true,
      cacheKey: 'k',
    });
    expect(two).toMatchObject({ text: 'Trouvé.', calls: [] });
    expect(sent[1]!.body).toMatchObject({
      tool_choice: { type: 'none' },
      messages: [
        { role: 'user' },
        { role: 'assistant', content: [thought, { text: 'Je cherche.' }, gesture] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: '1 vélo' }] },
      ],
    });
  });

  it('a gesture cut in the middle is not made', async () => {
    const gesture = { type: 'tool_use', id: 't1', name: 'find', input: { q: 'v' } };
    const { made } = brain(streamed([{ type: 'text', text: 'Je' }, gesture], 'max_tokens'));
    const cut = await made.think({ instructions: '', items: [hello], tools, cacheKey: 'k' });
    expect(cut.calls).toEqual([]);
    expect(cut.kept).toHaveLength(1);
  });

  it('O6: a refused key and an empty account are told apart', async () => {
    const ask = { instructions: '', items: [hello], tools: [], cacheKey: 'k' };
    await expect(brain(refused(401, 'invalid x-api-key')).made.think(ask)).rejects.toMatchObject({
      status: 401,
    });
    await expect(
      brain(refused(400, 'Your credit balance is too low')).made.think(ask),
    ).rejects.toMatchObject({ status: 402 });
    await expect(brain(streamed([], 'refusal')).made.think(ask)).rejects.toMatchObject({
      status: 422,
    });
  });

  it('looks at a picture and a document, and nothing else', async () => {
    const file = { bytes: new Uint8Array([1, 2]), name: 'a', question: 'Quoi ?' };
    const { made, sent } = brain(
      streamed([{ type: 'text', text: 'Un ticket' }], 'end_turn'),
      streamed([{ type: 'text', text: 'Une facture' }], 'end_turn'),
    );
    expect((await made.look({ ...file, mime: 'image/png' })).text).toBe('Un ticket');
    await made.look({ ...file, mime: 'application/pdf' });
    expect(sent.map((s) => JSON.stringify(s.body.messages))).toEqual([
      expect.stringContaining('"media_type":"image/png"'),
      expect.stringContaining('"type":"document"'),
    ]);
    await expect(made.look({ ...file, mime: 'audio/mpeg' })).rejects.toMatchObject({ status: 415 });
  });

  it('a conversation begins with the person, and an empty line is left out', () => {
    expect(
      messagesOf([
        { kind: 'said', who: 'trame', text: 'Salut' },
        { kind: 'said', who: 'person', text: ' ' },
        hello,
      ]),
    ).toEqual([{ role: 'user', content: [{ type: 'text', text: 'Bonjour' }] }]);
  });

  it('offers models that each make a brain', () => {
    for (const { id } of CLAUDE.models) expect(CLAUDE.brain('k', id).think).toBeTypeOf('function');
  });
});
