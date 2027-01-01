import { z } from 'zod';

/** How an account opens: an agreement given there, a key, an address, a code, or the person's own hand. */
export type Way = 'agreement' | 'key' | 'address' | 'code' | 'hand';

export interface Line {
  /** Its own id, among those of its source. */
  id: string;
  name: string;
  /** What its logo is known by. */
  logo: string | null;
  /** The account or the address it opens. */
  account: string;
  way: Way;
  writes: boolean;
  state: 'open' | 'paused' | 'broken';
  usedAt: string | null;
  /** The names its routines may call it by. */
  known: string[];
  /** Opens only when the person asks; null when it does not apply. */
  asked: boolean | null;
  can: { pause: boolean; leave: boolean };
}
export interface Source<Who> {
  kind: string;
  lines(who: Who): Promise<Line[]>;
  set?(who: Who, id: string, patch: LinePatch): Promise<unknown>;
  leave?(who: Who, id: string): Promise<unknown>;
}
export const LinePatch = z
  .object({ paused: z.boolean(), asked: z.boolean() })
  .partial()
  .refine((p) => Object.keys(p).length > 0);
export type LinePatch = z.infer<typeof LinePatch>;
