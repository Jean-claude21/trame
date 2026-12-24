import type { OfferId } from './domain.ts';
import { OFFER_IDS } from './domain.ts';
import type { Store } from './ports.ts';

export const LOCAL_PAY = '/v1/store/local';

/** Development without a store: opening the checkout pays, and nobody is charged. */
export const localStore = (publicUrl: string): Store => ({
  local: true,
  offers: OFFER_IDS as OfferId[],
  checkout: async ({ order, back }) =>
    `${publicUrl}${LOCAL_PAY}?${new URLSearchParams({ order, back })}`,
  read: () => null,
});
