import type { OfferId } from '@/shared/data/plan.ts';

/** What `GET /v1/admin/overview` answers. */
export interface Overview {
  people: { total: number; fresh: number; active: number; plus: number };
  /** Millionths of a dollar, and seconds of calls. */
  spent: { today: number; month: number; callSeconds: number };
  /** Trame's own services this month, in millionths of a euro. */
  serviced: { runs: number; cost: number; counted: number };
  sold: { currency: string; total: number; sales: number }[];
  sales: {
    id: string;
    email: string | null;
    offer: OfferId;
    amount: string;
    currency: string;
    paidAt: string;
  }[];
  version: string | null;
  /** The nightly copy of the database; null when none is made here. */
  copies: { last: { at: string; bytes: number } | null; late: boolean } | null;
  services: { id: Service; on: boolean }[];
}
export type Service =
  | 'mail'
  | 'assistant'
  | 'voice'
  | 'files'
  | 'calendar'
  | 'identity'
  | 'messenger'
  | 'push'
  | 'store';

export interface Person {
  id: string;
  email: string;
  name: string | null;
  role: 'member' | 'admin';
  createdAt: string;
  signedInAt: string | null;
  spaces: number;
  changes: number;
  paidUntil: string | null;
  extraSeconds: number;
  extraMicro: number;
  callSeconds: number;
  cost: number;
  steps: { kept: number | null; reminder: number | null; assistant: number | null };
}
/** Something asked for that nothing could do, and how many asked. */
export interface Need {
  need: string;
  people: number;
}
export interface People {
  total: number;
  people: Person[];
}
