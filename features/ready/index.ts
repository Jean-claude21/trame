import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export { offeredApps, takeReady } from './application.ts';
export type { OfferedApp } from './domain.ts';
export { modelOf, personal, type Model } from './model.ts';
export {
  giveModel,
  listModels,
  previewModel,
  readModel,
  stopModel,
  takeModel,
  type GivenModel,
  type ModelShown,
} from './models.ts';
export { readyRoutes } from './server.ts';

export const MODELS_MIGRATIONS: MigrationSource = {
  scope: 'models',
  dir: join(import.meta.dirname, 'migrations'),
};
