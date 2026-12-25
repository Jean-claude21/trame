import { afterEach, expect, it, vi } from 'vitest';
import { openaiBrain } from './index.ts';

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
  const brain = openaiBrain({ apiKey: 'k', model: 'm', price: { input: 1, cached: 1, output: 1 } });
  const answers = [busy(), says('Bonjour')];
  const calls = vi.fn(async () => answers.shift()!);
  vi.stubGlobal('fetch', calls);
  expect((await brain.think(ask)).text).toBe('Bonjour');
  expect(calls).toHaveBeenCalledTimes(2);
  answers.push(new Response('no', { status: 401 }));
  await expect(brain.think(ask)).rejects.toMatchObject({ status: 401 });
  expect(calls).toHaveBeenCalledTimes(3);
});
