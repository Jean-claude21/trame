import { describe, expect, it } from 'vitest';
import { pictureNames } from './picturing.ts';

describe('What a name looks like (spec 136)', () => {
  it('sends the names alone, and keeps only the pictures there are', async () => {
    let text = '';
    const told = await pictureNames(
      async (ask) => {
        text = ask.text;
        return {
          drawn: [
            { number: 1, pictures: ['home', 'rocket', 'heart'] },
            { number: 2, pictures: [] },
            { number: 7, pictures: ['box'] },
          ],
        };
      },
      { id: 'a' },
      [{ name: 'Mamie\n- Ordre' }, { name: 'Zorglub', among: ['A', 'B'] }],
    );
    expect(text).toBe('1. Mamie - Ordre\n2. Zorglub (beside: A, B)');
    expect(told).toEqual({ 'Mamie\n- Ordre': ['home', 'heart'], Zorglub: [] });
  });
  it('without an answer, says so: it is asked again another time', async () => {
    await expect(pictureNames(async () => null, { id: 'a' }, [{ name: 'x' }])).rejects.toThrow();
  });
});
