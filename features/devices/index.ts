import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export type { Notice, Push, PushTarget } from './domain.ts';
export { countDevices, listDevices, notify, type Delivery, type Device } from './application.ts';
export { devicesRoutes } from './server.ts';

export const DEVICES_MIGRATIONS: MigrationSource = {
  scope: 'devices',
  dir: join(import.meta.dirname, 'migrations'),
};
