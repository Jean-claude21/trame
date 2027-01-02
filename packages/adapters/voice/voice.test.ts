import { describe, expect, it } from 'vitest';
import { voiceTickets } from './index.ts';

const voice = voiceTickets({
  apiKey: 'k',
  models: ['first', 'spare'],
  voice: 'Kore',
  price: { heard: 0, spoken: 0 },
  each: [
    { seen: 0.002, kept: 1 },
    { seen: 0.015, kept: 0.05 },
  ],
  again: { text: 0.75, audio: 3, image: 1 },
});
const used = { seen: 0, text: 0, audio: 0, image: 0, kept: 0, door: 0 };

describe('What a call reads again and sees (spec 129)', () => {
  it('pays each kind at its price, and the sound of the turn only once', () => {
    expect(voice.context(0, { ...used, text: 1000, image: 100 })).toBe(850);
    const sound = voice.context(0, { ...used, audio: 1000 });
    expect(sound).toBe(3000);
    expect(voice.context(10, { ...used, audio: 1000 })).toBeLessThan(sound);
    expect(voice.context(1000, { ...used, audio: 1000 })).toBe(0);
  });
  it('pays less for what was kept, by the voice that answered', () => {
    const kept = { ...used, text: 1000, kept: 1000 };
    expect(voice.context(0, kept)).toBe(750);
    expect(voice.context(0, { ...kept, door: 1 })).toBe(38);
  });
  it('pays the camera by the minute', () => {
    expect(voice.context(0, { ...used, seen: 60 })).toBe(2000);
    expect(voice.context(0, { ...used, seen: 60, door: 1 })).toBe(15_000);
  });
});
