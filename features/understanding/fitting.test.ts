import { describe, expect, it } from 'vitest';
import { fitFields } from './fitting.ts';

const type = {
  id: 't',
  name: 'Sorties',
  description: '',
  fields: [
    { key: 'when', label: 'Payé le', kind: 'date' },
    { key: 'due', label: 'Échéance', kind: 'date' },
    { key: 'cost', label: 'Prix', kind: 'money' },
  ],
};
const details = [{ key: 'date', label: 'Date', kind: 'date' }];

describe('Which field takes what (spec 130)', () => {
  it('offers only the free fields, and keeps nothing the AI makes up', async () => {
    let text = '';
    const told = await fitFields(
      async (ask) => {
        text = ask.text;
        return {
          pairs: [
            { detail: 'date', field: 'when' },
            { detail: 'date2', field: 'due' },
            { detail: 'date', field: '' },
          ],
        };
      },
      { id: 'a' },
      { type, details, taken: ['cost'] },
    );
    expect(told).toEqual({ date: 'when' });
    expect(text).toContain('Échéance');
    expect(text).not.toContain('Prix');
  });
  it('without an answer, leaves it all to the person', async () => {
    expect(await fitFields(async () => null, { id: 'a' }, { type, details, taken: [] })).toEqual(
      {},
    );
  });
});
