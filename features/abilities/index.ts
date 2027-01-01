import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export { Ability, nearest, type Way } from './domain.ts';
export {
  describeAbilities,
  inventory,
  meetNeed,
  noteNeed,
  openNeeds,
  type Offered,
} from './application.ts';
export { abilitiesRoutes } from './server.ts';

export const ABILITIES_MIGRATIONS: MigrationSource = {
  scope: 'abilities',
  dir: join(import.meta.dirname, 'migrations'),
};
