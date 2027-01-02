import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export {
  meaningLines,
  ROLES,
  TELL_MEANING,
  type Meaning,
  type MeaningState,
  type Role,
} from './domain.ts';
export {
  answerMeaning,
  learn,
  listMeanings,
  readRights,
  rolesOf,
  setRights,
  startLearning,
  type LearnDeps,
  type Reader,
} from './application.ts';
export { fitFields } from './fitting.ts';
export { fileNames } from './guessing.ts';
export { partsIn, type Part } from './parting.ts';
export { pictureNames } from './picturing.ts';
export { understandingRoutes } from './server.ts';

export const UNDERSTANDING_MIGRATIONS: MigrationSource = {
  scope: 'understanding',
  dir: join(import.meta.dirname, 'migrations'),
};
