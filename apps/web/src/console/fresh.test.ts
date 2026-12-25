import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EVERY_MS, keepFresh, STILL_MS } from './fresh.ts';

const target = () => {
  const on = new Map<string, () => void>();
  return {
    on,
    addEventListener: (name: string, run: () => void) => on.set(name, run),
    removeEventListener: (name: string) => on.delete(name),
  };
};
let page: ReturnType<typeof target> & { visibilityState: string };
let win: ReturnType<typeof target>;

beforeEach(() => {
  vi.useFakeTimers();
  page = { ...target(), visibilityState: 'visible' };
  win = target();
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', win);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('A1: each minute, not while hidden, not once left alone, and at once on coming back', async () => {
  const again = vi.fn(async () => undefined);
  const stop = keepFresh(again);
  await vi.advanceTimersByTimeAsync(3 * EVERY_MS);
  expect(again).toHaveBeenCalledTimes(3);
  page.visibilityState = 'hidden';
  await vi.advanceTimersByTimeAsync(5 * EVERY_MS);
  expect(again).toHaveBeenCalledTimes(3);
  page.visibilityState = 'visible';
  page.on.get('visibilitychange')!();
  // The window's focus comes with it: one read, not two.
  win.on.get('focus')!();
  await vi.advanceTimersByTimeAsync(0);
  expect(again).toHaveBeenCalledTimes(4);
  await vi.advanceTimersByTimeAsync(STILL_MS);
  const alone = again.mock.calls.length;
  await vi.advanceTimersByTimeAsync(60 * EVERY_MS);
  expect(again).toHaveBeenCalledTimes(alone);
  win.on.get('pointermove')!();
  expect(again).toHaveBeenCalledTimes(alone + 1);
  stop();
  await vi.advanceTimersByTimeAsync(5 * EVERY_MS);
  expect(again).toHaveBeenCalledTimes(alone + 1);
  expect([page.on.size, win.on.size]).toEqual([0, 0]);
});
