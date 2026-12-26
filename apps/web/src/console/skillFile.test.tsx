import { describe, expect, it } from 'vitest';
import { readSkillFile, skillFile } from './skillFile.ts';

describe('a skill as a SKILL.md file (spec 024)', () => {
  it('writes and reads back the same skill', () => {
    const skill = {
      name: 'Point de la semaine',
      description: 'Quand la personne demande où elle en est : ce qui arrive, ce qui attend.',
      body: '# Point\n\n1. Les dates des 7 prochains jours\n2. Ce qui attend une décision',
      category: 'Bilans',
    };
    const file = skillFile(skill);
    expect(file.startsWith('---\nname: Point de la semaine\ndescription: "Quand')).toBe(true);
    expect(readSkillFile(file)).toEqual(skill);
  });
  it('reads a file written elsewhere: quotes, folded description, no front matter', () => {
    expect(
      readSkillFile(
        "---\nname: 'weekly-review'\ndescription: >\n  Use it on Fridays\n  to look back.\nlicense: MIT\n---\nSteps",
      ),
    ).toEqual({
      name: 'weekly-review',
      description: 'Use it on Fridays to look back.',
      body: 'Steps',
      category: '',
    });
    expect(readSkillFile('# Ranger les reçus\n\nLire chaque reçu.')).toMatchObject({
      name: 'Ranger les reçus',
      description: '',
    });
    expect(readSkillFile('Sans titre', 'fichier').name).toBe('fichier');
  });
});
