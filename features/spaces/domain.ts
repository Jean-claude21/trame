import { z } from 'zod';

export const ROLES = ['read', 'propose', 'edit', 'owner'] as const;
export type Role = (typeof ROLES)[number];
/** The roles an invitation can give: ownership is never handed through a link. */
export const INVITE_ROLES = ['read', 'propose', 'edit'] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

export type SpaceKind = 'personal' | 'shared';

/** What a role lets a person do in a space (spec 003, table of roles). */
export type Action = 'read' | 'propose' | 'apply' | 'manage';

const RANK: Record<Role, number> = { read: 0, propose: 1, edit: 2, owner: 3 };
const NEEDS: Record<Action, Role> = {
  read: 'read',
  propose: 'propose',
  apply: 'edit',
  manage: 'owner',
};

export function can(role: Role | null, action: Action): boolean {
  return role !== null && RANK[role] >= RANK[NEEDS[action]];
}

/** An invitation link works for seven days, once. */
export const INVITE_DAYS = 7;

export function inviteExpiry(now: Date): Date {
  return new Date(now.getTime() + INVITE_DAYS * 24 * 60 * 60 * 1000);
}

export interface Space {
  id: string;
  name: string;
  kind: SpaceKind;
  role: Role;
  members: number;
  /** The collection quick captures land in (« Notes » at first), or null when none is chosen. */
  captureTypeId: string | null;
}

export interface Member {
  accountId: string;
  email: string;
  role: Role;
  joinedAt: Date;
}

export const SpaceName = z.string().trim().min(1).max(80);
export const InviteInput = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .transform((value) => value.toLowerCase()),
  role: z.enum(INVITE_ROLES),
});

/**
 * Whether a change to the members leaves the space with an owner. `owners` counts the owners now;
 * `losesOwner` is true when the change removes or demotes one of them.
 */
export function keepsAnOwner(owners: number, losesOwner: boolean): boolean {
  return !losesOwner || owners > 1;
}

/** Deleting a space asks for its name, typed again exactly (spaces trimmed). */
export function deletionConfirmed(spaceName: string, typed: unknown): boolean {
  return typeof typed === 'string' && typed.trim() === spaceName.trim();
}
