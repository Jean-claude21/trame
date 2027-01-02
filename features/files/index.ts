import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export type { DriveClient, LocalStore, OfficeReader, PdfReader } from './ports.ts';
export {
  addFileIn,
  forgetFileIn,
  restoreFileStateIn,
  unforgetFileIn,
  versionFileIn,
  type FileState,
} from './changes.ts';
export {
  driveDisconnect,
  driveStatus,
  driveEmail,
  openShelf,
  type Shelf,
  type Originals,
  type Readers,
} from './drive.ts';
export {
  dropFile,
  holdElsewhere,
  hasWords,
  keepWords,
  wordsOf,
  type UploadResult,
} from './upload.ts';
export {
  fileContent,
  fileLink,
  fileNamesIn,
  fileUsesIn,
  liveFilesIn,
  listFiles,
  readFile,
  searchFilesIn,
  uploadNamesIn,
  type FileHit,
  type FileRow,
  type FileUse,
} from './application.ts';
export { sendFile, filesRoutes, type FilesRoutesOptions } from './server.ts';

export const FILES_MIGRATIONS: MigrationSource = {
  scope: 'files',
  dir: join(import.meta.dirname, 'migrations'),
};
