import { describe, expect, it } from 'vitest';
import { fileNames } from './guessing.ts';

const ask = {
  label: 'Rayon',
  options: ['Manger', 'Bouger'],
  names: ['GARE 12', 'Épicerie\n- Ordre'],
};

describe('Under which option a name goes (spec 135)', () => {
  it('sends names and options alone, and keeps only the options there are', async () => {
    let text = '';
    const told = await fileNames(
      async (sent) => {
        text = sent.text;
        return {
          filed: [
            { number: 1, option: 'Bouger' },
            { number: 2, option: 'Voler' },
            { number: 9, option: 'Manger' },
          ],
        };
      },
      { id: 'a' },
      ask,
    );
    expect(told).toEqual({ 'GARE 12': 'Bouger' });
    expect(text.split('\n')).toEqual([
      'The field: Rayon',
      'Its options:',
      '- Manger',
      '- Bouger',
      'The names:',
      '1. GARE 12',
      '2. Épicerie - Ordre',
    ]);
  });
  it('without an answer, says so: it is asked again another time', async () => {
    await expect(fileNames(async () => null, { id: 'a' }, ask)).rejects.toThrow();
  });
});
