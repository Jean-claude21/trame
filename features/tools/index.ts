import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  accessThrough,
  addTool,
  lastUses,
  removeTool,
  patchTool,
  refreshTool,
} from './plugging.ts';
export {
  callTool,
  decideCall,
  onCallEnded,
  endedCall,
  listCalls,
  toolText,
  type CallAnswer,
  type ToolCallRow,
} from './calls.ts';
export { describeTools, reachOf, serviceNamed } from './saying.ts';
export { listTools, type Tool, type Tools } from './application.ts';
export { HOUSE, HOUSE_NAME, openHouse, type House, type Meter } from './house.ts';
export { toolsRoutes } from './server.ts';

export const TOOLS_MIGRATIONS: MigrationSource = {
  scope: 'tools',
  dir: join(import.meta.dirname, 'migrations'),
};
