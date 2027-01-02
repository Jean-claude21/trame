import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export * from './domain-guard.ts';
export * from './domain-views.ts';
export * from './domain-formula.ts';
export {
  createApp,
  createAppIn,
  deleteAppIn,
  restoreAppIn,
  updateAppIn,
  updateApp,
  type RemovedApp,
} from './apps.ts';
export {
  createType,
  copyTypeIn,
  createTypeIn,
  deleteTypeIn,
  restoreTypeIn,
  typeIn,
  updateTypeIn,
  previewType,
  updateType,
  type CloseDecision,
  type CreateTypeResult,
} from './types.ts';
export { createViewIn, deleteViewIn, restoreViewIn, updateViewIn, viewIn } from './views.ts';
export { createSkillIn, deleteSkillIn, restoreSkillIn, skillIn, updateSkillIn } from './skills.ts';
export {
  type Skill,
  looksIn,
  readStructure,
  type App,
  type Structure,
  type Type,
  type View,
} from './application.ts';
export { changeHabit, dropHabit, keepHabit, listHabits, MAX_HABITS, type Habit } from './habits.ts';
export type { Pictures } from './looks.ts';
export { structureRoutes } from './server.ts';

export const STRUCTURE_MIGRATIONS: MigrationSource = {
  scope: 'structure',
  dir: join(import.meta.dirname, 'migrations'),
};
