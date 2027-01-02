import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export { onMail, sortMail, type Sorting } from './sorting.ts';
export { openMail, readMail, searchMail } from './reading.ts';
export { patchMail, sendMail, writeMail, keepFile, setMail } from './sending.ts';
export type { Box, Item, MailDeps } from './application.ts';
export { mailRoutes } from './server.ts';

export const MAIL_MIGRATIONS: MigrationSource = {
  scope: 'mail',
  dir: join(import.meta.dirname, 'migrations'),
};
