import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export * from './operations.ts';
export {
  acceptChange,
  listChanges,
  listEntries,
  readEntry,
  refuseChange,
  submitChange,
  undoChange,
  type Change,
  type Entry,
} from './application.ts';
export { entriesRoutes } from './server.ts';

export const ENTRIES_MIGRATIONS: MigrationSource = {
  scope: 'entries',
  dir: join(import.meta.dirname, 'migrations'),
};
