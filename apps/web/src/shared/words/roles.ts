import type { Role } from '@/shared/data/shapes.ts';
import * as m from '@/paraglide/messages.js';

/** The role's name, and what it lets do. */
export const ROLE_NAME: Record<Role, () => string> = {
  read: m.role_read,
  propose: m.role_propose,
  edit: m.role_edit,
  owner: m.role_owner,
};
export const ROLE_HINT: Record<Role, () => string> = {
  read: m.role_read_explained,
  propose: m.role_propose_explained,
  edit: m.role_edit_explained,
  owner: m.role_owner_explained,
};
