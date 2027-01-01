import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export type { Machines, Seen, Why } from './domain.ts';
export {
  browse,
  eraseBrowser,
  forgetSite,
  letGo,
  patchSite,
  readBrowser,
  startSweep,
  sweepBrowsers,
  type BrowserDeps,
  type Site,
} from './application.ts';
export { browserRoutes } from './server.ts';

export const BROWSER_MIGRATIONS: MigrationSource = {
  scope: 'browser',
  dir: join(import.meta.dirname, 'migrations'),
};
