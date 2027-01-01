import { z } from 'zod';

export type Plan = 'free' | 'plus';

export interface Limits {
  /** Spaces the person made, the personal one included. */
  spaces: number;
  /** Apps in one space; null: as many as wanted. */
  apps: number | null;
  /** People in one shared space, invitations included. */
  people: number;
  /** Calls to Trame's own AI in a month. */
  callSeconds: number;
  /** What Trame's own AI and services may cost in a month, in millionths of a euro (spec 105). */
  creditMicro: number;
}
export const LIMITS: Record<Plan, Limits> = {
  free: { spaces: 1, apps: 3, people: 1, callSeconds: 10 * 60, creditMicro: 500_000 },
  plus: { spaces: 3, apps: null, people: 5, callSeconds: 60 * 60, creditMicro: 2_500_000 },
};

export const CURRENCY = 'EUR';
export const OFFERS = {
  plus_month: { price: 7, months: 1, seconds: 0, micro: 0 },
  plus_year: { price: 70, months: 12, seconds: 0, micro: 0 },
  minutes: { price: 3, months: 0, seconds: 60 * 60, micro: 0 },
  services: { price: 3, months: 0, seconds: 0, micro: 3_000_000 },
} as const;
export type OfferId = keyof typeof OFFERS;
export const OFFER_IDS = Object.keys(OFFERS) as OfferId[];

/** Share of the month from which the person is told. */
export const WARN_SHARE = 0.8;
/** Share of the month kept for the conversation, once what runs by itself has stopped. */
const RESERVE = 0.1;
/** What one routine may cost in a month when nothing else is said. */
export const ROUTINE_MICRO = 500_000;

/** Whether Trame's AI may still think: what nobody waits for stops first. */
export const mayThink = (
  { month, used, extra }: { month: number; used: number; extra: number },
  behind: boolean,
) => month - used + extra > (behind ? 0 : -month * RESERVE);

/** Days before the end when the person is told. */
export const WARN_DAYS = 7;

/** The same day some months later, or the last day of a shorter month. */
export function addMonths(from: Date, months: number): Date {
  const to = new Date(from);
  to.setUTCDate(1);
  to.setUTCMonth(to.getUTCMonth() + months);
  const last = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate();
  to.setUTCDate(Math.min(from.getUTCDate(), last));
  return to;
}

/** Paying early loses nothing: the new period starts where the current one ends. */
export const extended = (until: Date | null, months: number, now: Date) =>
  addMonths(until && until > now ? until : now, months);

/** Seconds of a call that go over what the month gives: they come out of those bought. */
export const overMonth = (month: number, before: number, seconds: number) =>
  Math.max(0, before + seconds - month) - Math.max(0, before - month);

/** How much of a price comes from what was bought, the month's own given first; null: not enough. */
export function paidFrom(price: number, left: number, extra: number): { bought: number } | null {
  const bought = price - Math.min(price, Math.max(0, left));
  return bought > extra ? null : { bought };
}
/** What stays of a price kept before: never more than it, and what was bought is given back first. */
export function settled(held: { price: number; bought: number }, price: number) {
  const end = Math.min(held.price, price);
  return { price: end, bought: Math.max(0, end - (held.price - held.bought)) };
}

/** What the store asks for: names as on a receipt, a phone to pay with. */
export const CheckoutInput = z.object({
  offer: z.enum(OFFER_IDS as [OfferId, ...OfferId[]]),
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  phone: z
    .string()
    .transform((v) => v.replace(/[^0-9]/g, ''))
    .pipe(z.string().min(6).max(15)),
  country: z.string().regex(/^[A-Z]{2}$/),
  /** Where the person comes back to, in the console. */
  space: z.uuid(),
});
