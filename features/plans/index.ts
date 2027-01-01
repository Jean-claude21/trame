import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export {
  addMonths,
  LIMITS,
  OFFERS,
  OFFER_IDS,
  type Limits,
  type OfferId,
  type Plan,
} from './domain.ts';
export {
  callSeconds,
  callSpent,
  checkAppsIn,
  checkPeopleIn,
  checkSpacesIn,
  giveIn,
  needPlusIn,
  planOf,
  sellPlans,
  settle,
  startPlanClock,
  stopIn,
  tellEnds,
} from './application.ts';
export { causeNow, spendingFor, type Cause } from './cause.ts';
export {
  chargeIn,
  checkCredit,
  countDollarsAt,
  inCredit,
  knowRoutinesBy,
  serviceMeter,
  servicesUsed,
  type ServicesUsed,
} from './credit.ts';
export { localStore } from './local-store.ts';
export type { Sale, Store } from './ports.ts';
export { plansRoutes, type PlansRoutesOptions } from './server.ts';

export const PLANS_MIGRATIONS: MigrationSource = {
  scope: 'plans',
  dir: join(import.meta.dirname, 'migrations'),
};
