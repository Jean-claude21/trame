import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  agentIn,
  agentOfKey,
  agentState,
  countCall,
  createAgentIn,
  keyHash,
  listAgents,
  newKey,
  readWake,
  rotateKey,
  updateAgentIn,
  wakeAgentIn,
  type Agent,
  type AgentPerson,
  type AgentState,
  type AgentView,
} from './application.ts';
export { agentsRoutes } from './server.ts';

export const AGENTS_MIGRATIONS: MigrationSource = {
  scope: 'agents',
  dir: join(import.meta.dirname, 'migrations'),
};
