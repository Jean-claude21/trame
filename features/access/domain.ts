import { z } from 'zod';

/**
 * What an access may do in one app: nothing, read, or edit (every write can be undone). An access
 * is an assistant the person connected (OAuth, feature `connector`) or a program with a key.
 */
export const RIGHTS = ['none', 'read', 'edit'] as const;
export type Right = (typeof RIGHTS)[number];
const RANK: Record<Right, number> = { none: 0, read: 1, edit: 2 };

export const atLeast = (right: Right, wanted: Right) => RANK[right] >= RANK[wanted];

/** The weakest of several rights (a Change touching several apps needs every one). */
export function weakest(rights: Right[]): Right {
  return rights.reduce<Right>((low, r) => (RANK[r] < RANK[low] ? r : low), 'edit');
}

/** A program's key: shown once, kept as its SHA-256 only. */
export const KEY_PREFIX = 'trm_';

/** Rights by app, or by collection on its own. */
export const Rights = z.record(z.uuid(), z.enum(RIGHTS));
/** Calls a day, at most; null for no limit. */
export const DailyLimit = z.int().min(1).max(100000).nullable();
const Name = z.string().trim().min(1).max(60);

export const AccessInput = z.object({
  name: Name,
  rights: Rights.default({}),
  dailyLimit: DailyLimit.default(100),
  /** What it writes arrives « to check »: the default, a program does not hear the person. */
  verify: z.boolean().default(true),
});
export type AccessInput = z.input<typeof AccessInput>;

/** What changing an access may touch: only the keys given, never a default. */
export const AccessPatch = z
  .object({
    name: Name,
    rights: Rights,
    dailyLimit: DailyLimit,
    verify: z.boolean(),
    paused: z.boolean(),
  })
  .partial();
export type AccessPatch = z.infer<typeof AccessPatch>;
