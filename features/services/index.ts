import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  joinFiles,
  keepRows,
  proveBring,
  serve,
  tryService,
  type Brought,
  type ServicesDeps,
  type Tried,
} from './application.ts';
export { servicesRoutes } from './server.ts';

export const SERVICES_MIGRATIONS: MigrationSource = {
  scope: 'services',
  dir: join(import.meta.dirname, 'migrations'),
};
