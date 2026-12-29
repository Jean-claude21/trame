import type { z } from 'zod';

/** One thing found. `id` names it for good: the same thing seen again has the same one. */
export type Row = { id: string } & Record<string, string | number | null>;

export interface Work {
  /** Reaches the public internet only. */
  fetch: typeof fetch;
  signal: AbortSignal;
  now: Date;
}

/** One service: what it takes, what a run costs, and its work. */
export interface Service<I = unknown> {
  name: string;
  title: string;
  description: string;
  input: z.ZodType<I>;
  /** What a row holds, by its parts. */
  gives: Record<string, string>;
  /** Millionths of a euro for one run that worked. */
  price: number;
  run(input: I, work: Work): Promise<Row[]>;
}
/** A service with its input's shape checked where it is written, then kept beside the others. */
export const service = <I>(s: Service<I>): Service => s as unknown as Service;

export type Refusal =
  | 'unknown_service'
  | 'invalid_input'
  | 'address_refused'
  | 'unreachable'
  | 'page_not_found'
  | 'site_refuses'
  | 'page_too_large'
  | 'not_a_page'
  | 'nothing_found'
  | 'no_feed'
  | 'too_slow'
  | 'busy';
/** Why a run gave nothing: a code, and words when they help. */
export class Refused extends Error {
  constructor(
    readonly code: Refusal,
    readonly words = '',
  ) {
    super(words || code);
    this.name = 'Refused';
  }
}
