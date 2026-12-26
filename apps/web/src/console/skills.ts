import type { Skill } from './api.ts';

export const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();

export interface SkillGroup {
  /** The same however it is typed; empty for those under no category. */
  key: string;
  /** As the first skill of the group writes it. */
  name: string;
  skills: Skill[];
}

/** The skills under their categories, in alphabetical order; those under none come last. */
export function groupSkills(skills: Skill[]): SkillGroup[] {
  const groups = new Map<string, SkillGroup>();
  for (const skill of skills) {
    const key = fold(skill.category);
    const group = groups.get(key) ?? { key, name: skill.category.trim(), skills: [] };
    group.skills.push(skill);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => Number(!a.key) - Number(!b.key) || a.key.localeCompare(b.key),
  );
}

/** Whether every word looked for is in its name, when to use it, or its category. */
export function skillMatches(
  skill: { name: string; description: string; category?: string },
  words: string,
): boolean {
  const text = fold(`${skill.name} ${skill.description} ${skill.category ?? ''}`);
  return fold(words)
    .split(' ')
    .every((word) => text.includes(word));
}
