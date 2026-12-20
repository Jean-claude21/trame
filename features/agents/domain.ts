import { z } from 'zod';

/** What an agent, or an assistant, may do in one app. */
export const RIGHTS = ['none', 'read', 'propose', 'edit'] as const;
export type Right = (typeof RIGHTS)[number];
const RANK: Record<Right, number> = { none: 0, read: 1, propose: 2, edit: 3 };

export const atLeast = (right: Right, wanted: Right) => RANK[right] >= RANK[wanted];

/** The weakest of several rights (a Change touching several apps needs every one). */
export function weakest(rights: Right[]): Right {
  return rights.reduce<Right>((low, r) => (RANK[r] < RANK[low] ? r : low), 'edit');
}

/** The right in one app: the one given for it, else the fallback (an agent's is « none »). */
export function rightIn(rights: Record<string, Right>, appId: string, fallback: Right): Right {
  return rights[appId] ?? fallback;
}

/** An agent's key: shown once, kept as its SHA-256 only. */
export const KEY_PREFIX = 'trm_';

const Name = z.string().trim().min(1).max(60);
const Rights = z.record(z.uuid(), z.enum(RIGHTS));
const Limit = z.int().min(1).max(100000);
/** Where a routine wakes the agent: an https address that only receives a wake number. */
const WakeUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'https address')
  .nullable();

export const AgentInput = z.object({
  name: Name,
  rights: Rights.default({}),
  dailyLimit: Limit.default(100),
  wakeUrl: WakeUrl.default(null),
});
export type AgentInput = z.input<typeof AgentInput>;

/** What changing an agent may touch: only the keys given, never a default. */
export const AgentPatch = z
  .object({ name: Name, rights: Rights, dailyLimit: Limit, wakeUrl: WakeUrl, paused: z.boolean() })
  .partial();
export type AgentPatch = z.infer<typeof AgentPatch>;
