import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export type { Mailer as SpacesMailer } from './ports.ts';
export { inviteMail } from './mail.ts';
export {
  acceptInvitation,
  cancelInvitation,
  createSpace,
  declineInvitation,
  deleteSpace,
  ensurePersonalSpace,
  invitationInfo,
  invite,
  listMembers,
  listPeople,
  memberRoleIn,
  peopleIn,
  listSpaces,
  removeMember,
  renameSpace,
  setCapture,
  captureTypeOf,
  requireRole,
  roleIn,
  setRole,
  type InvitationInfo,
  type Person,
  type PendingInvitation,
} from './application.ts';
export { spacesRoutes, type SpacesRoutesOptions } from './server.ts';

export const SPACES_MIGRATIONS: MigrationSource = {
  scope: 'spaces',
  dir: join(import.meta.dirname, 'migrations'),
};
