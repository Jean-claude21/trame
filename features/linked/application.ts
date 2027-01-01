import { AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { LinePatch, type Line, type Source } from './domain.ts';

export interface LinkedDeps {
  sources: Source<Account>[];
  /** The person's routines on that name one of these, and the way to pause them. */
  uses(account: Account, known: string[]): Promise<{ id: string; name: string }[]>;
  pause(account: Account, routines: string[]): Promise<void>;
  onError?: (error: unknown) => void;
}
export type Linked = Omit<Line, 'known'> & { kind: string; uses: string[] };

/** Everything the person connected; a source that fails is named, and hides nothing else. */
export async function listLinked(
  deps: LinkedDeps,
  account: Account,
): Promise<{ linked: Linked[]; silent: string[] }> {
  const silent: string[] = [];
  const parts = await Promise.all(
    deps.sources.map(async (source) => {
      try {
        return await Promise.all(
          (await source.lines(account)).map(async ({ known, ...line }) => ({
            ...line,
            kind: source.kind,
            uses: (await deps.uses(account, known)).map((r) => r.name),
          })),
        );
      } catch (error) {
        deps.onError?.(error);
        silent.push(source.kind);
        return [];
      }
    }),
  );
  return { linked: parts.flat(), silent };
}

const sourceOf = (deps: LinkedDeps, kind: string) => {
  const source = deps.sources.find((s) => s.kind === kind);
  if (!source) throw new AppError('linked_not_found', 404);
  return source;
};
async function lineOf(source: Source<Account>, account: Account, id: string): Promise<Line> {
  const line = (await source.lines(account)).find((l) => l.id === id);
  if (!line) throw new AppError('linked_not_found', 404);
  return line;
}

export async function setLinked(
  deps: LinkedDeps,
  account: Account,
  kind: string,
  id: string,
  input: unknown,
): Promise<void> {
  const patch = LinePatch.safeParse(input);
  if (!patch.success) throw new AppError('invalid_linked', 400);
  const source = sourceOf(deps, kind);
  const line = await lineOf(source, account, id);
  if (!source.set || (patch.data.paused !== undefined && !line.can.pause))
    throw new AppError('linked_not_paused', 409);
  await source.set(account, id, patch.data);
}

/** Disconnects one, and pauses what cannot go on without it: their names come back. */
export async function leaveLinked(
  deps: LinkedDeps,
  account: Account,
  kind: string,
  id: string,
): Promise<{ paused: string[] }> {
  const source = sourceOf(deps, kind);
  const line = await lineOf(source, account, id);
  if (!source.leave || !line.can.leave) throw new AppError('linked_stays', 409);
  const routines = await deps.uses(account, line.known);
  await source.leave(account, id);
  await deps.pause(
    account,
    routines.map((r) => r.id),
  );
  return { paused: routines.map((r) => r.name) };
}
