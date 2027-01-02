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
export {
  advance,
  decideWork,
  listWorks,
  readWork,
  startWork,
  startWorks,
  watchWork,
  worksIdle,
  type Doing,
  type Hands,
  type Outcome,
  type StepView,
  type WorksDeps,
  type WorkView,
} from './application.ts';
export { worksRoutes } from './server.ts';

export const WORKS_MIGRATIONS: MigrationSource = {
  scope: 'works',
  dir: join(import.meta.dirname, 'migrations'),
};
