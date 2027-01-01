import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export * from './domain-formula.ts';
export {
  createApp,
  createAppIn,
  createType,
  copyTypeIn,
  deleteAppIn,
  restoreAppIn,
  createTypeIn,
  createViewIn,
  deleteViewIn,
  restoreViewIn,
  updateViewIn,
  viewIn,
  createSkillIn,
  deleteSkillIn,
  restoreSkillIn,
  skillIn,
  updateSkillIn,
  type Skill,
  deleteTypeIn,
  restoreTypeIn,
  typeIn,
  updateAppIn,
  updateTypeIn,
  previewType,
  readStructure,
  updateApp,
  updateType,
  type App,
  type RemovedApp,
  type CloseDecision,
  type CreateTypeResult,
  type Structure,
  type Type,
  type View,
} from './application.ts';
export { changeHabit, dropHabit, keepHabit, listHabits, MAX_HABITS, type Habit } from './habits.ts';
export { structureRoutes } from './server.ts';

export const STRUCTURE_MIGRATIONS: MigrationSource = {
  scope: 'structure',
  dir: join(import.meta.dirname, 'migrations'),
};
