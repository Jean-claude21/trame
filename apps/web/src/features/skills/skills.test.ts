import { describe, expect, it } from 'vitest';
import type { Skill } from '@/shared/data/shapes.ts';
import { groupSkills, skillMatches } from './skills.ts';

const skill = (name: string, category = '', description = ''): Skill => ({
  id: name,
  name,
  category,
  description,
  body: '',
  updatedAt: '',
});

describe('skills in order (spec 080)', () => {
  it('groups by category, however it is typed, and puts the others last (S3, S5)', () => {
    const groups = groupSkills([
      skill('a'),
      skill('b', 'Réunions'),
      skill('c', 'Études'),
      skill('d', ' reunions '),
    ]);
    expect(groups.map((g) => [g.name, g.skills.map((s) => s.id)])).toEqual([
      ['Études', ['c']],
      ['Réunions', ['b', 'd']],
      ['', ['a']],
    ]);
  });
  it('finds by name, use or category, without accents (S4)', () => {
    const one = skill('Compte rendu', 'Réunions', 'Après un rendez-vous.');
    expect(skillMatches(one, 'REUNION')).toBe(true);
    expect(skillMatches(one, 'apres compte')).toBe(true);
    expect(skillMatches(one, '')).toBe(true);
    expect(skillMatches(one, 'compte facture')).toBe(false);
  });
});
