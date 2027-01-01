import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export type { DriveClient, LocalStore, OfficeReader, PdfReader } from './ports.ts';
export {
  addFileIn,
  driveDisconnect,
  driveStatus,
  driveEmail,
  dropFile,
  holdElsewhere,
  openShelf,
  type Shelf,
  fileContent,
  fileLink,
  fileNamesIn,
  fileUsesIn,
  forgetFileIn,
  hasWords,
  keepWords,
  liveFilesIn,
  listFiles,
  readFile,
  restoreFileStateIn,
  searchFilesIn,
  unforgetFileIn,
  uploadNamesIn,
  versionFileIn,
  wordsOf,
  type FileHit,
  type FileRow,
  type FileState,
  type FileUse,
  type Originals,
  type Readers,
  type UploadResult,
} from './application.ts';
export { sendFile, filesRoutes, type FilesRoutesOptions } from './server.ts';

export const FILES_MIGRATIONS: MigrationSource = {
  scope: 'files',
  dir: join(import.meta.dirname, 'migrations'),
};
