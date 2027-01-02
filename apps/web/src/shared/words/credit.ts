import { getLocale } from '@/paraglide/runtime.js';
/** What one call costs, in millionths of a euro: a price, or at most. */
interface Priced {
  price?: number;
  upTo?: number;
}

/** The tool every account has: Trame's own services, which take from its credit (spec 093). */
export const isHouse = (tool: { preset: string | null }) => tool.preset === 'trame';

/** Millionths of a euro in euros, with the thousandths a single call costs. */
export const euros = (micro: number) =>
  (micro / 1e6).toLocaleString(getLocale(), {
    style: 'currency',
    currency: 'EUR',
    // A tenth of a cent is said only where it is most of the price.
    maximumFractionDigits: micro < 100_000 ? 3 : 2,
  });

/** A number as it is typed here: « 0,05 » in French. */
export const typedNumber = (n: number) =>
  n.toLocaleString(getLocale(), { maximumFractionDigits: 3, useGrouping: false });

/** What one call costs, at most when only its end tells. */
export const costOf = (action: Priced | undefined) => action?.price ?? action?.upTo ?? 0;

/** A monthly limit that may be kept, in euros. */
export const limitHolds = (euros: number) => euros > 0 && euros <= 100;
