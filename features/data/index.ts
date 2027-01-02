import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export { DELETE_WORDS, deleteAccount } from './application.ts';
export { exportArchive } from './export.ts';
export { copySpace, type Copied, type CopyDeps } from './copy.ts';
export { dataRoutes, type DataRoutesOptions } from './server.ts';

export const DATA_MIGRATIONS: MigrationSource = {
  scope: 'data',
  dir: join(import.meta.dirname, 'migrations'),
};
