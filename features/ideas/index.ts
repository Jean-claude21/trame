import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  addIdea,
  answerIdea,
  answerTouched,
  listIdeas,
  seekIdeas,
  type IdeasDeps,
} from './application.ts';
export { ideasRoutes } from './server.ts';

export const IDEAS_MIGRATIONS: MigrationSource = {
  scope: 'ideas',
  dir: join(import.meta.dirname, 'migrations'),
};
