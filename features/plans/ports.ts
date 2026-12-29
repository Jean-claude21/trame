import type { OfferId } from './domain.ts';

/** A sale the store says is paid. */
export interface Sale {
  id: string;
  offer: OfferId;
  /** The order it answers, when the checkout was opened here. */
  order: string | null;
  email: string;
  amount: string;
  currency: string;
}

/** Who takes the payments. Implemented in packages/adapters/, or by the local stand-in. */
export interface Store {
  /** The offers it has a product for. */
  offers: OfferId[];
  /** The page of payment, or that the store does not accept this phone. */
  checkout(input: {
    order: string;
    offer: OfferId;
    email: string;
    firstName: string;
    lastName: string;
    phone: string;
    country: string;
    back: string;
  }): Promise<string | { refused: 'phone' }>;
  /** Reads an event: 'forged' when its signature is not the store's, null when it is no sale of ours. */
  read(body: string, header: (name: string) => string | undefined): Sale | 'forged' | null;
  /** The stand-in only: its page of payment is a route here. */
  local?: true;
}
