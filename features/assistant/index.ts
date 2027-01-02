import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export * from './domain-tools.ts';
export * from './domain-words.ts';
export { doTool } from './gesture.ts';
export { instructionsOf, toolsFor, type AssistantDeps, type Turn } from './turn.ts';
export { talk } from './application.ts';
export { callsOf, checkLimit, spend, usageOf } from './money.ts';
export { hearNote, lookAlone, sayAloud, tidyAlone, workAlone } from './alone.ts';
export { readAlone } from './one-reading.ts';
export type { TalkMessage } from './talks.ts';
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
