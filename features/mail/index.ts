import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  onMail,
  openMail,
  patchMail,
  readMail,
  searchMail,
  sendMail,
  sortMail,
  writeMail,
  keepFile,
  setMail,
  type Box,
  type Item,
  type MailDeps,
  type Sorting,
} from './application.ts';
export { mailRoutes } from './server.ts';

export const MAIL_MIGRATIONS: MigrationSource = {
  scope: 'mail',
  dir: join(import.meta.dirname, 'migrations'),
};
