import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  costOfRoutine,
  createRoutineIn,
  deleteRoutineIn,
  listRoutines,
  onlyOne,
  restoreRoutineIn,
  routineIn,
  routineState,
  tidiedAt,
  updateRoutineIn,
  type Routine,
  type RoutineState,
} from './saved.ts';
export {
  onRoutineEnded,
  runDue,
  runRoutineNow,
  startRoutineClock,
  takeChatMessages,
  tellByRoutine,
} from './running.ts';
export { replanMomentsIn } from './moments.ts';
export { type Answer, type RoutineDeps, type RunResult, type Served } from './speaking.ts';
export { fieldsOfRule, typeOfRule } from './rule.ts';
export { routinesRoutes } from './server.ts';

export const ROUTINES_MIGRATIONS: MigrationSource = {
  scope: 'routines',
  dir: join(import.meta.dirname, 'migrations'),
};
