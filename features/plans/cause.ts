import { AsyncLocalStorage } from 'node:async_hooks';

/** Who a cost is for: the conversation when nothing is said. */
export interface Cause {
  routine?: { id: string };
  /** The work, and the most it may cost. */
  work?: { id: string; most: number };
  /** Nobody waits for it: it stops before the conversation does. */
  behind?: boolean;
}

const causes = new AsyncLocalStorage<Cause>();
export const causeNow = (): Cause => causes.getStore() ?? {};
/** Everything spent inside is counted for this cause, added to the one around it. */
export const spendingFor = <T>(cause: Cause, work: () => T): T =>
  causes.run({ ...causeNow(), ...cause }, work);
