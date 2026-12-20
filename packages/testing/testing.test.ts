import { describe, expect, it } from 'vitest';
import { createFakeClock } from './index.ts';

describe('createFakeClock', () => {
  it('moves only when told to', () => {
    const clock = createFakeClock(new Date('2026-12-17T10:00:00Z'));
    expect(clock.now().toISOString()).toBe('2026-12-17T10:00:00.000Z');
    clock.advance(60_000);
    expect(clock.now().toISOString()).toBe('2026-12-17T10:01:00.000Z');
  });
});
