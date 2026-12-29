import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  acceptShare,
  changeShare,
  createShare,
  linkShare,
  listShared,
  listShares,
  previewShare,
  removeShare,
  shareInfo,
  type SharedRow,
  type ShareInfo,
  type SharePreview,
  type ShareRow,
} from './application.ts';
export { readShared, sharedFile, writeShared, type SharedPart } from './reading.ts';
export { sharesRoutes, type SharesRoutesOptions } from './server.ts';

export const SHARES_MIGRATIONS: MigrationSource = {
  scope: 'shares',
  dir: join(import.meta.dirname, 'migrations'),
};
