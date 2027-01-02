import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export { joinFiles, type ServicesDeps } from './sending.ts';
export { keepRows, serve, type Brought } from './application.ts';
export { proveBring, tryService, type Tried } from './trying.ts';
export { servicesRoutes } from './server.ts';

export const SERVICES_MIGRATIONS: MigrationSource = {
  scope: 'services',
  dir: join(import.meta.dirname, 'migrations'),
};
