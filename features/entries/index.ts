import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export * from './operations.ts';
export {
  acceptChange,
  changeSources,
  createByRoutineIn,
  lockChanges,
  listChanges,
  listDeleted,
  countEntries,
  gapsOf,
  entriesNamed,
  entriesNow,
  linkedEntries,
  nameOf,
  onWrite,
  listEntries,
  MAX_ENTRIES,
  readEntry,
  nearEntry,
  refuseChange,
  search,
  submitChange,
  undoChange,
  type Change,
  type DeletedEntry,
  type Entry,
  type Gaps,
  type Impact,
  type SearchResult,
} from './application.ts';
export { entriesRoutes } from './server.ts';

export const ENTRIES_MIGRATIONS: MigrationSource = {
  scope: 'entries',
  dir: join(import.meta.dirname, 'migrations'),
};
