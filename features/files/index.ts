import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export type { DriveClient, LocalStore, PdfReader } from './ports.ts';
export {
  addFileIn,
  driveDisconnect,
  dropFile,
  fileContent,
  fileNamesIn,
  fileUsesIn,
  forgetFileIn,
  liveFilesIn,
  listFiles,
  readFile,
  restoreFileStateIn,
  searchFilesIn,
  unforgetFileIn,
  uploadNamesIn,
  versionFileIn,
  type FileHit,
  type FileRow,
  type FileState,
  type FileUse,
  type Originals,
  type UploadResult,
} from './application.ts';
export { filesRoutes, type FilesRoutesOptions } from './server.ts';

export const FILES_MIGRATIONS: MigrationSource = {
  scope: 'files',
  dir: join(import.meta.dirname, 'migrations'),
};
