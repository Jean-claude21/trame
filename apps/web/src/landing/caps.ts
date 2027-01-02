import { read } from '@/shared/data/api.ts';

/** What this installation has open: the page sells nothing that is not. */
export interface Capabilities {
  /** The offers its store has. */
  offers: string[];
  /** Its public address, without a final slash. */
  address: string;
}

/** What this installation has open. When its server does not answer, nothing is promised. */
export const readCaps = () =>
  read<Capabilities>('/v1/capabilities').catch((): Capabilities => ({ offers: [], address: '' }));
