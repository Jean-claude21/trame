import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  createApp,
  createAppIn,
  createType,
  createTypeIn,
  deleteTypeIn,
  restoreTypeIn,
  typeIn,
  updateAppIn,
  updateTypeIn,
  previewType,
  readStructure,
  updateApp,
  updateType,
  type App,
  type CloseDecision,
  type CreateTypeResult,
  type Structure,
  type Type,
} from './application.ts';
export { structureRoutes } from './server.ts';

export const STRUCTURE_MIGRATIONS: MigrationSource = {
  scope: 'structure',
  dir: join(import.meta.dirname, 'migrations'),
};
