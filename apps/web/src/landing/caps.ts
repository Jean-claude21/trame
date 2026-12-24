import { read } from '@/console/api.ts';
import type { Capabilities } from './Landing.tsx';

/** What this installation has open. When its server does not answer, nothing is promised. */
export const readCaps = () =>
  read<Capabilities>('/v1/capabilities').catch((): Capabilities => ({ offers: [], address: '' }));
