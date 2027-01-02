import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export { routineState, type Routine, type RoutineState } from './kept.ts';
export {
  costOfRoutine,
  createRoutineIn,
  deleteRoutineIn,
  listRoutines,
  onlyOne,
  restoreRoutineIn,
  routineIn,
  tidiedAt,
  updateRoutineIn,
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
