import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export type { Mailer as SpacesMailer } from './ports.ts';
export { inviteMail } from './mail.ts';
export {
  acceptInvitation,
  cancelInvitation,
  declineInvitation,
  invitationInfo,
  invite,
  type InvitationInfo,
} from './invitations.ts';
export {
  createSpace,
  deleteSpace,
  ensurePersonalSpace,
  memberRoleIn,
  listSpaces,
  renameSpace,
  setCapture,
  captureTypeOf,
  requireRole,
  roleIn,
} from './application.ts';
export {
  listMembers,
  listPeople,
  peopleIn,
  removeMember,
  setRole,
  type Person,
  type PendingInvitation,
} from './members.ts';
export { spacesRoutes, type SpacesRoutesOptions } from './server.ts';

export const SPACES_MIGRATIONS: MigrationSource = {
  scope: 'spaces',
  dir: join(import.meta.dirname, 'migrations'),
};
