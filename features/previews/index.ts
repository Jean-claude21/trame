import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export { knownPreviews, previewPicture, readPreviews } from './application.ts';
export type { OpenPage, OpenPicture } from './ports.ts';
export { previewsRoutes, sendPicture, type PreviewsRoutesOptions } from './server.ts';

export const PREVIEWS_MIGRATIONS: MigrationSource = {
  scope: 'previews',
  dir: join(import.meta.dirname, 'migrations'),
};
