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
  onWrite,
  refuseChange,
  submitChange,
  undoChange,
  type DeletedEntry,
} from './application.ts';
export {
  countEntries,
  gapsOf,
  entriesNamed,
  entriesNow,
  linkedEntries,
  listEntries,
  MAX_ENTRIES,
  readEntry,
  nearEntry,
  search,
  trashedIn,
  type Gaps,
  type SearchResult,
} from './reading.ts';
export { nameOf, type Change, type Entry, type Impact } from './kept.ts';
export { entriesRoutes } from './server.ts';

export const ENTRIES_MIGRATIONS: MigrationSource = {
  scope: 'entries',
  dir: join(import.meta.dirname, 'migrations'),
};
