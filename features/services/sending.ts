import { createHash } from 'node:crypto';
import { type Database, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { type Originals, fileContent } from '@trame/files';
import { type RoutineWhat, clockAt } from '@trame/routines';
import { type Tools, type CallAnswer, callTool } from '@trame/tools';
import { filesIn, withFiles } from './domain.ts';

export interface ServicesDeps {
  db: Database;
  tools: Tools;
  originals: Originals;
}
export type Bring = Extract<RoutineWhat, { kind: 'bring' }>;
export type Act = Extract<RoutineWhat, { kind: 'act' }>;
export interface Work {
  accountId: string;
  spaceId: string;
  routineId: string;
  timeZone: string;
  lastRunAt: string | null;
}
/** Everything attached to one call, as its service accepts it at most. */
const MAX_FILES = 25 * 1024 * 1024;

export const digest = (text: string) => createHash('sha256').update(text).digest('hex');

/** The words a refused call leaves, as one reason the person's screen knows. */
const REASONS = new Set([
  'sign_in',
  'unreachable',
  'refused',
  'service_off',
  'not_allowed',
  'not_a_tool',
  'address_refused',
  'file_missing',
  'file_not_found',
  'files_too_large',
  'page_not_found',
  'page_too_large',
  'site_refuses',
  'not_a_page',
  'nothing_found',
  'no_feed',
  'too_slow',
  'busy',
  'service_credit',
  'service_limit',
]);
export const reasonOf = (text: string) => {
  const word = text.split(':')[0]!;
  return REASONS.has(word)
    ? `service_${word}`.replace('service_service', 'service')
    : 'service_failed';
};

/** The files named in a call, read where they are and put in as it leaves. */
export async function joinFiles(
  { db, originals }: Pick<ServicesDeps, 'db' | 'originals'>,
  account: Account,
  spaceId: string,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const files = new Map<string, Record<'content' | 'name' | 'type', string>>();
  let size = 0;
  for (const id of filesIn(input)) {
    const file = await fileContent(db, originals, account, spaceId, id);
    size += file.bytes.length;
    if (size > MAX_FILES) throw new AppError('files_too_large', 413);
    files.set(id, {
      content: Buffer.from(file.bytes).toString('base64'),
      name: file.name,
      type: file.mime,
    });
  }
  return files.size ? withFiles(input, files) : input;
}

/** One call as the person agreed to it: its files put in as it leaves, its answer whole. */
export async function send(
  deps: ServicesDeps,
  account: Account,
  spaceId: string,
  ask: { tool: string; action: string; input: Record<string, unknown>; name: string },
  via: 'routine' | 'console',
  routine?: { id: string; monthly?: number | undefined },
): Promise<CallAnswer> {
  const { db, tools } = deps;
  return callTool(
    db,
    tools,
    account,
    { tool: ask.tool, action: ask.action, input: ask.input, why: ask.name },
    {
      via,
      spaceId,
      agreed: true,
      whole: true,
      ...(routine ? { routine } : {}),
      fill: (input) => joinFiles(deps, account, spaceId, input),
    },
  );
}

export const days = (work: Pick<Work, 'timeZone' | 'lastRunAt'>) => {
  const today = clockAt(new Date(), work.timeZone).slice(0, 10);
  // The first time, « since the last one » is the day before.
  const last = clockAt(
    work.lastRunAt ? new Date(work.lastRunAt) : new Date(Date.now() - 86_400_000),
    work.timeZone,
  ).slice(0, 10);
  return { today, last };
};
