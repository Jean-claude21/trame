/** A clock tests can move by hand. Features take a clock instead of calling Date.now(). */
export interface Clock {
  now(): Date;
}

export interface FakeClock extends Clock {
  advance(ms: number): void;
}

export function createFakeClock(start = new Date('2026-01-01T00:00:00Z')): FakeClock {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance: (ms) => {
      current += ms;
    },
  };
}
export { createTestDatabase, type TestDatabase } from './db.ts';
