import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export {
  changeRule,
  dropRule,
  judgeUse,
  learnRule,
  listRules,
  noteUse,
  readLearnt,
  skillNamed,
  statesOf,
  takeNoticed,
  type Learnt,
  type SkillsDeps,
  type Weigh,
} from './application.ts';
export { faultsIn, noticedLines, ruleLines, unfounded, type Measure, type Rule } from './domain.ts';
export { skillsRoutes } from './server.ts';

export const SKILLS_MIGRATIONS: MigrationSource = {
  scope: 'skills',
  dir: join(import.meta.dirname, 'migrations'),
};
