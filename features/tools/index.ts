import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  addTool,
  callTool,
  decideCall,
  describeTools,
  endedCall,
  listCalls,
  listTools,
  reachOf,
  serviceNamed,
  toolText,
  type CallAnswer,
  type Tool,
  type ToolCallRow,
  type Tools,
} from './application.ts';
export { toolsRoutes } from './server.ts';

export const TOOLS_MIGRATIONS: MigrationSource = {
  scope: 'tools',
  dir: join(import.meta.dirname, 'migrations'),
};
