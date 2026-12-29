import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  accessState,
  countCall,
  createKeyIn,
  holderOfKey,
  keyIn,
  listKeys,
  newKey,
  rotateKey,
  updateKeyIn,
  USED_TODAY,
  type AccessKey,
  type AccessState,
  type AccessView,
  type KeyHolder,
} from './application.ts';
export { accessRoutes } from './server.ts';

export const ACCESS_MIGRATIONS: MigrationSource = {
  // The name the first ones were applied under (spec 016): changing it would run them again.
  scope: 'agents',
  dir: join(import.meta.dirname, 'migrations'),
};
