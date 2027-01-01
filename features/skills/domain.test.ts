import { describe, expect, it } from 'vitest';
import { faultsIn, noticedLines, ruleLines, twinOf, unfounded, type Rule } from './domain.ts';

const rule = (text: string, more: Partial<Rule> = {}): Rule => ({
  id: text,
  skill: 'write',
  text,
  was: null,
  about: '',
  shared: false,
  active: true,
  again: 0,
  mine: true,
  ...more,
});

describe('learned from corrections, the pure part (spec 108)', () => {
  it('L10: sees holes and empty parts, and leaves links, boxes, code and formulas alone', () => {
    expect(
      faultsIn(
        '# Lettre\n\nBonjour [Nom du recruteur],\n\n## Motivation\n\n## Suite\n\nLe {{date}}, TBD.',
      ),
    ).toEqual([
      'a hole left to fill: [Nom du recruteur]',
      'nothing under the title « Motivation »',
      'a hole left to fill: {{date}}',
      'a hole left to fill: TBD',
    ]);
    expect(
      faultsIn(
        '# Titre\n\n## Partie\n\n- [x] fait\n- [ ] à faire\n\nVoir [la page](https://a.test), [la note][1] et `[nom]`, $[a, b]$.\n\n```\n[trou ici]\n```',
      ),
    ).toEqual([]);
    // A part that holds a drawing or code is not empty; the last title may be.
    expect(faultsIn('## Code\n\n```\nx\n```\n\n## Fin')).toEqual([
      'nothing under the title « Fin »',
    ]);
  });
  it('finds the figures written nowhere, however they are typed', () => {
    expect(
      unfounded('Loyer 1 250,00 €, dépôt 2 500 €, 3 pièces, 48 m²', ['1250 euros', 'surface: 48']),
    ).toEqual(['2500']);
  });
  it('L3 L7 L15: each rule under its case, those turned off left out, and never looser', () => {
    const lines = ruleLines([
      rule('Trois paragraphes au plus'),
      rule('Tutoyer', { about: 'Awa' }),
      rule('En anglais', { active: false }),
    ]).join('\n');
    expect(lines).toContain('never loosens a consent or a limit');
    expect(lines.indexOf('Tutoyer')).toBeGreaterThan(lines.indexOf('Only when it is about Awa'));
    expect(lines.indexOf('Trois')).toBeLessThan(lines.indexOf('Only when it is about Awa'));
    expect(lines).not.toContain('anglais');
    expect(ruleLines([])).toEqual([]);
  });
  it('L5: the same rule is known by its words, for the same case only', () => {
    const held = [rule('Trois paragraphes, au plus.')];
    expect(twinOf(held, 'trois paragraphes au plus', '')).toBe(held[0]);
    expect(twinOf(held, 'trois paragraphes au plus', 'Awa')).toBeUndefined();
  });
  it('says nothing when nothing was noticed', () => expect(noticedLines([])).toEqual([]));
});
