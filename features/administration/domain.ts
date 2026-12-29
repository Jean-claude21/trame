import { z } from 'zod';

/** What this installation can have connected, by what it does. */
export const SERVICES = [
  'mail',
  'assistant',
  'voice',
  'files',
  'calendar',
  'identity',
  'messenger',
  'push',
  'store',
] as const;
export type Service = (typeof SERVICES)[number];

/** What an administrator may do to someone's plan. */
export const PlanAct = z.discriminatedUnion('act', [
  z.object({ act: z.literal('offer'), months: z.number().int().min(1).max(12) }),
  z.object({ act: z.literal('minutes'), minutes: z.number().int().min(1).max(600) }),
  /** Euros of Trame's own services (spec 093). */
  z.object({ act: z.literal('services'), euros: z.number().int().min(1).max(50) }),
  z.object({ act: z.literal('stop') }),
]);
export type PlanAct = z.infer<typeof PlanAct>;

/** People shown at once: a search finds the others. */
export const PEOPLE_MAX = 50;

/** A search is looked for as it is typed: `%` and `_` mean themselves. */
export const likely = (q: string) =>
  `%${q
    .trim()
    .toLowerCase()
    .replace(/[\\%_]/g, '\\$&')}%`;
