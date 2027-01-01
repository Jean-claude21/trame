import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export { PATIENCE_MS, WHERE, type Computers, type Run, type RunFile } from './domain.ts';
export {
  compute,
  followOpen,
  readRun,
  runsIdle,
  startRuns,
  stopRun,
  takeFile,
  type ComputerDeps,
} from './application.ts';
export { eraseComputer } from './box.ts';
export { computerRoutes } from './server.ts';

export const COMPUTER_MIGRATIONS: MigrationSource = {
  scope: 'computer',
  dir: join(import.meta.dirname, 'migrations'),
};
