import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  accessThrough,
  addTool,
  callTool,
  decideCall,
  onCallEnded,
  describeTools,
  endedCall,
  listCalls,
  lastUses,
  listTools,
  removeTool,
  patchTool,
  reachOf,
  refreshTool,
  serviceNamed,
  toolText,
  type CallAnswer,
  type Tool,
  type ToolCallRow,
  type Tools,
} from './application.ts';
export { HOUSE, HOUSE_NAME, openHouse, type House, type Meter } from './house.ts';
export { toolsRoutes } from './server.ts';

export const TOOLS_MIGRATIONS: MigrationSource = {
  scope: 'tools',
  dir: join(import.meta.dirname, 'migrations'),
};
