import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  doTool,
  instructionsOf,
  talk,
  toolsFor,
  callsOf,
  checkLimit,
  spend,
  usageOf,
  hearNote,
  lookAlone,
  readAlone,
  sayAloud,
  tidyAlone,
  workAlone,
  type AssistantDeps,
  type TalkMessage,
  type Turn,
} from './application.ts';
export { handsOf, tellWork } from './hands.ts';
export { weighOf } from './checking.ts';
export { judgeOf, wordsOf } from './rules.ts';
export { forgetOwnAi, readOwnAi } from './own.ts';
export { givenFile, seeFile } from './give.ts';
export { tellRun } from './computing.ts';
export { assistantRoutes } from './server.ts';

export const ASSISTANT_MIGRATIONS: MigrationSource = {
  scope: 'assistant',
  dir: join(import.meta.dirname, 'migrations'),
};
