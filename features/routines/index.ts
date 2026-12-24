import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  createRoutineIn,
  deleteRoutineIn,
  listRoutines,
  restoreRoutineIn,
  replanMomentsIn,
  routineIn,
  routineState,
  runDue,
  runRoutineNow,
  startRoutineClock,
  takeChatMessages,
  tidiedAt,
  updateRoutineIn,
  type Routine,
  type RoutineDeps,
  type RoutineState,
} from './application.ts';
export { routinesRoutes } from './server.ts';

export const ROUTINES_MIGRATIONS: MigrationSource = {
  scope: 'routines',
  dir: join(import.meta.dirname, 'migrations'),
};
