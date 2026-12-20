import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  chatOf,
  messengerStatus,
  newLinkCode,
  receive,
  setMessengerSpace,
  unlinkMessenger,
  type MessengerStatus,
} from './application.ts';
export { messengerRoutes, type MessengerRoutesOptions } from './server.ts';

export const MESSENGER_MIGRATIONS: MigrationSource = {
  scope: 'messenger',
  dir: join(import.meta.dirname, 'migrations'),
};
