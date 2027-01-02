import { describe, expect, it } from 'vitest';
import { INSTRUCTIONS } from '@trame/connector';
import { refusedIn } from './gesture.ts';
import { toolsFor } from './turn.ts';
import { instructionsFor } from './domain-words.ts';

const said = (mode: 'text' | 'voice') =>
  instructionsFor({
    base: INSTRUCTIONS,
    mode,
    name: 'Awa',
    locale: 'fr',
    now: 'today',
    timeZone: 'Europe/Paris',
    space: { id: 's', name: 'Perso' },
    on: '',
    tools: [],
    reach: '',
    formats: '',
  });

describe('the half that speaks', () => {
  it('is never told of the gesture it does not have', () => {
    expect(toolsFor('voice').some((t) => t.name === 'shape')).toBe(false);
    expect(said('text')).toMatch(/\bshape\b/);
    expect(said('voice')).not.toMatch(/\bshape\b/);
  });
  it('leaves of a refusal its kind, never what was said', () => {
    expect(
      refusedIn(
        'Refused: value_bad_value {"key":"secret","label":"Rendez-vous","kind":"date"}. Nothing',
      ),
    ).toEqual({ code: 'value_bad_value', kind: 'date' });
    expect(refusedIn('No tool dentiste.')).toEqual({ code: 'no_tool' });
    expect(refusedIn('Applied (change x)')).toBeNull();
  });
});
