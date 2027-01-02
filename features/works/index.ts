import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export {
  aboutRead,
  GESTURES,
  LEVELS,
  SAID,
  Step,
  WorkInput,
  wrongStep,
  type Level,
  type KeptStep,
  type WorkState,
} from './domain.ts';
export { advance, worksIdle } from './running.ts';
export {
  decideWork,
  listWorks,
  readWork,
  startWork,
  startWorks,
  watchWork,
} from './application.ts';
export type { Doing, Hands, Outcome, StepView, WorksDeps, WorkView } from './kept.ts';
export { worksRoutes } from './server.ts';

export const WORKS_MIGRATIONS: MigrationSource = {
  scope: 'works',
  dir: join(import.meta.dirname, 'migrations'),
};
