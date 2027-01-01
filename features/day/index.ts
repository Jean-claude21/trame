import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export { answerThing, dayHands, myDay, startDay, type Day, type DayDeps } from './application.ts';
export { dayRoutes } from './server.ts';

export const DAY_MIGRATIONS: MigrationSource = {
  scope: 'day',
  dir: join(import.meta.dirname, 'migrations'),
};
