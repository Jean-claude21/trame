import { describe, expect, it } from 'vitest';
import {
  DatabaseHealthResponse,
  ErrorResponse,
  HealthResponse,
  listHue,
  nextHue,
  TOPIC_HUES,
} from './index.ts';

describe('the look of a topic (spec 120)', () => {
  it('gives a new topic the colour least used', () => {
    expect(nextHue([])).toBe(TOPIC_HUES[0]);
    expect(nextHue([TOPIC_HUES[0], TOPIC_HUES[1]])).toBe(TOPIC_HUES[2]);
    expect(nextHue([...TOPIC_HUES, TOPIC_HUES[0]])).toBe(TOPIC_HUES[1]);
  });
  it('gives its first list the colour of the topic, then one to each', () => {
    const hues = [0, 1, 2, 3].map((i) => listHue(TOPIC_HUES[2], i));
    expect(hues[0]).toBe(TOPIC_HUES[2]);
    expect(new Set(hues).size).toBe(4);
    expect(listHue(12, 0)).toBe(12);
  });
});

describe('contracts', () => {
  it('accept the documented shapes and refuse others', () => {
    expect(HealthResponse.safeParse({ status: 'ok' }).success).toBe(true);
    expect(HealthResponse.safeParse({ status: 'down' }).success).toBe(false);
    expect(DatabaseHealthResponse.safeParse({ status: 'unconfigured' }).success).toBe(true);
    expect(ErrorResponse.safeParse({ error: { code: 'internal' } }).success).toBe(true);
    expect(ErrorResponse.safeParse({ error: 'internal' }).success).toBe(false);
  });
});
