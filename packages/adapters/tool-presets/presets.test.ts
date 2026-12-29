import { describe, expect, it } from 'vitest';
import { TOOL_PRESETS } from './index.ts';

describe('a catalogue of actions (spec 083)', () => {
  const carrier = TOOL_PRESETS.find((p) => p.carrier)!.carrier!;
  const told = (more: object = {}) =>
    JSON.stringify({
      endpoint: { id: 'videos.list', kind: 'data', method: 'GET', cost: { type: 'free' }, ...more },
    });
  const input = { endpoint_id: 'videos.list', params: {} };

  it('E1: only a free reading, told as such by the service for that very action, reads', () => {
    expect(carrier.about(input)).toMatchObject({ name: 'videos.list' });
    expect(carrier.about({})).toBeNull();
    expect(carrier.reads(told(), input)).toBe(true);
    expect(carrier.reads(told({ kind: 'action' }), input)).toBe(false);
    expect(carrier.reads(told({ cost: { type: 'per_call' } }), input)).toBe(false);
    expect(carrier.reads(told({ id: 'other' }), input)).toBe(false);
    expect(carrier.reads(told(), { ...input, method: 'POST' })).toBe(false);
    expect(carrier.reads(told(), { ...input, uploads: [{ name: 'a' }] })).toBe(false);
    expect(carrier.reads('{"error":"unknown endpoint"}', input)).toBe(false);
    expect(carrier.reads('not json', input)).toBe(false);
  });
});
