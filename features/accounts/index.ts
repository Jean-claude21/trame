import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export type { OutsidePerson, Identity, Mailer, OutgoingMail } from './ports.ts';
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
  setMascot,
  setName,
  signIn,
  signOut,
  signUp,
  verifyPassword,
} from './application.ts';
export { photoOf, photoResponse, type Photo } from './photo.ts';
export { localIdentity } from './local-identity.ts';
export {
  accountsRoutes,
  requireAdmin,
  ACTING,
  requireSession,
  sameOrigin,
  type AccountEnv,
  type AccountsRoutesOptions,
} from './server.ts';

export const ACCOUNTS_MIGRATIONS: MigrationSource = {
  scope: 'accounts',
  dir: join(import.meta.dirname, 'migrations'),
};
