import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export type { Mailer, OutgoingMail } from './ports.ts';
export { resetMail } from './mail.ts';
export {
  acceptTerms,
  accountById,
  accountIn,
  hashPassword,
  hashToken,
  requestReset,
  resetPassword,
  resolveSession,
  setLocale,
  setName,
  signIn,
  signOut,
  signUp,
  verifyPassword,
} from './application.ts';
export {
  accountsRoutes,
  requireSession,
  sameOrigin,
  SESSION_COOKIE,
  type AccountEnv,
  type AccountsRoutesOptions,
} from './server.ts';

export const ACCOUNTS_MIGRATIONS: MigrationSource = {
  scope: 'accounts',
  dir: join(import.meta.dirname, 'migrations'),
};
