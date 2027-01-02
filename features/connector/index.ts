import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export * from './domain-tools.ts';
export { connectedAssistants, revokeAssistant } from './oauth.ts';
export { screenResources, SCREEN_MIME } from './screens.ts';
export { drawnOf, type Drawn } from './drawn.ts';
export {
  callTool,
  habitLines,
  sheetRows,
  toolsListed,
  toolsOf,
  type ConnectorDeps,
  type Person,
  type SeenFile,
} from './tools.ts';
export * from './domain-actions.ts';
export { askInside, type AskTrame } from './manage.ts';
export { heldCall, waitingIn } from './confirm.ts';
export { connectorRoutes, type ConnectorRoutesOptions } from './server.ts';

export const CONNECTOR_MIGRATIONS: MigrationSource = {
  scope: 'connector',
  dir: join(import.meta.dirname, 'migrations'),
};
