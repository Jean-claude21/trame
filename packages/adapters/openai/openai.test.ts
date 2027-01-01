import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPENAI, openaiBrain } from './index.ts';

const busy = () =>
  new Response(
    JSON.stringify({
      error: { code: 'rate_limit_exceeded', message: 'Please try again in 5ms.' },
    }),
    { status: 429 },
  );
const says = (text: string) =>
  new Response(
    `data: ${JSON.stringify({ type: 'response.output_text.delta', delta: text })}\n\ndata: ${JSON.stringify({ type: 'response.completed', response: {} })}\n\n`,
  );
const ask = { instructions: '', items: [], tools: [], cacheKey: 'k' };
afterEach(() => vi.unstubAllGlobals());

it('waits out a limit reached for an instant, and says other failures at once (spec 069)', async () => {
  const brain = openaiBrain({ apiKey: 'k', model: 'm', price: { input: 1, output: 1 } });
  const answers = [busy(), says('Bonjour')];
  const calls = vi.fn(async () => answers.shift()!);
  vi.stubGlobal('fetch', calls);
  expect((await brain.think(ask)).text).toBe('Bonjour');
  expect(calls).toHaveBeenCalledTimes(2);
  answers.push(new Response('no', { status: 401 }));
  await expect(brain.think(ask)).rejects.toMatchObject({ status: 401 });
  expect(calls).toHaveBeenCalledTimes(3);
});

describe('what the words cost (spec 105)', () => {
  it('read again, they cost what the maker asks; kept the first time, a quarter more', async () => {
    const cost = async (details: object, id = 'gpt-6-luna') => {
      const event = {
        type: 'response.completed',
        response: {
          usage: { input_tokens: 10_000, output_tokens: 100, input_tokens_details: details },
        },
      };
      vi.stubGlobal('fetch', async () => new Response(`data: ${JSON.stringify(event)}\n\n`));
      try {
        return (await OPENAI.brain('k', { id, input: 0.1, output: 0.5 }).think(ask)).cost;
      } finally {
        vi.unstubAllGlobals();
      }
    };
    expect(await cost({})).toBe(1050);
    expect(await cost({ cached_tokens: 0, cache_write_tokens: 10_000 })).toBe(1300);
    expect(await cost({ cached_tokens: 9000, cache_write_tokens: 0 })).toBe(240);
    // A model whose price is not known is counted whole.
    expect(await cost({ cached_tokens: 9000 }, 'other')).toBe(1050);
  });
});
