import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  createRoutineIn,
  deleteRoutineIn,
  listRoutines,
  onlyOne,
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
  type Answer,
  type Routine,
  type RoutineDeps,
  type RoutineState,
  type Served,
} from './application.ts';
export { routinesRoutes } from './server.ts';

export const ROUTINES_MIGRATIONS: MigrationSource = {
  scope: 'routines',
  dir: join(import.meta.dirname, 'migrations'),
};
