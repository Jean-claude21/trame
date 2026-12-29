import type { Service } from '../src/contract.ts';
import { feed } from './feed/index.ts';
import { watch } from './watch/index.ts';

/** Every service of the workshop, in the order it is shown. */
export const SERVICES: Service[] = [watch, feed];
