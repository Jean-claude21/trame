import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export { problemOf, runFollow } from './engine.ts';
export type { Follow, SyncDeps } from './kept.ts';
export { keep, listFollows, startFollow, stopFollow, type FollowSeen } from './follows.ts';
export type { Clash } from './clashes.ts';
export { byKey } from './keys.ts';
export { closeAll } from './signin.ts';
export { closeDoor, followOfHook } from './doors.ts';
export { startSync } from './clock.ts';
export { syncRoutes } from './server.ts';
export { localTool, type LocalTool } from './local.ts';

export const SYNC_MIGRATIONS: MigrationSource = {
  scope: 'sync',
  dir: join(import.meta.dirname, 'migrations'),
};
