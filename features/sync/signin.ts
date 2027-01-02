import { AppError, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import type { Opened, SignIn } from './domain.ts';
import { byKey, sealKey } from './keys.ts';
import { toolOf, type SyncDeps } from './kept.ts';
import { problemOf } from './engine.ts';

const STATE = 'source-sign-in';
/** A page left open longer than this starts again. */
const LATE = 30 * 60_000;

interface Going {
  account: string;
  tool: string;
  space: string;
  at: number;
}

const signInOf = (deps: SyncDeps, id: string): SignIn => {
  const way = toolOf(deps, id).signIn;
  if (!way || !deps.vault) throw new AppError('follow_tool_unknown', 404);
  return way;
};
const accessOf = (deps: SyncDeps, account: string, id: string) =>
  byKey(deps.db, deps.vault, id)(account).catch(() => null);

/** What can be opened there, in one country. */
export async function choicesOf(deps: SyncDeps, id: string, region: string) {
  const way = signInOf(deps, id);
  try {
    const regions = await way.regions();
    const at = regions.includes(region) ? region : (regions[0] ?? '');
    return { region: at, regions, choices: at ? await way.choices(at) : [] };
  } catch (error) {
    throw new AppError(problemOf(error), 502);
  }
}

/** The address of the tool's own page, where the person agrees. */
export async function beginSignIn(
  deps: SyncDeps,
  account: Account,
  id: string,
  input: { choice?: unknown; space?: unknown },
): Promise<{ address: string }> {
  const way = signInOf(deps, id);
  if (typeof input.choice !== 'string' || !input.choice || input.choice.length > 200)
    throw new AppError('invalid_input', 400);
  const state: Going = {
    account: account.id,
    tool: id,
    space: typeof input.space === 'string' ? input.space : '',
    at: (deps.now ?? Date.now)(),
  };
  const address = await way
    .begin({
      choice: input.choice,
      state: Buffer.from(deps.vault!.seal(JSON.stringify(state), STATE)).toString('base64url'),
      back: `${deps.publicUrl}${way.back}`,
      locale: account.locale,
    })
    .catch((error: unknown) => {
      deps.onError?.(error);
      throw new AppError('source_refused', 502);
    });
  return { address };
}

/** Back from that page: the way in is kept, for the one person who left. Says where they were. */
export async function endSignIn(
  deps: SyncDeps,
  account: Account,
  query: { state?: string | undefined; code?: string | undefined },
): Promise<{ tool: string; space: string; problem: string | null }> {
  let going: Going | null = null;
  try {
    const sealed = Buffer.from(query.state ?? '', 'base64url').toString();
    going = JSON.parse(deps.vault!.open(sealed, STATE)) as Going;
  } catch {
    // Not one of ours.
  }
  if (!going || going.account !== account.id)
    return { tool: '', space: '', problem: 'source_late' };
  const { tool, space } = going;
  if ((deps.now ?? Date.now)() - going.at > LATE) return { tool, space, problem: 'source_late' };
  // Closed or refused there: nothing was opened.
  if (!query.code) return { tool, space, problem: 'source_declined' };
  try {
    const way = signInOf(deps, tool);
    const access = await way.finish(query.code, await accessOf(deps, account.id, tool));
    await sealKey(deps, account.id, tool, access);
  } catch (error) {
    deps.onError?.(error);
    return { tool, space, problem: 'source_refused' };
  }
  return { tool, space, problem: null };
}

export async function openedIn(deps: SyncDeps, account: Account, id: string): Promise<Opened[]> {
  const access = await accessOf(deps, account.id, id);
  return access ? signInOf(deps, id).opened(access) : [];
}

/** Closes one, there and here. */
export async function closeOne(
  deps: SyncDeps,
  account: Account,
  id: string,
  one: string,
): Promise<void> {
  const access = await accessOf(deps, account.id, id);
  if (!access) return;
  const left = await signInOf(deps, id).close(access, one);
  if (left) return sealKey(deps, account.id, id, left);
  await withSystem(deps.db, (c) =>
    c.query('delete from follow_keys where account_id = $1 and tool = $2', [account.id, id]),
  );
}
/** Everything opened there closes: the account leaves Trame. */
export async function closeAll(deps: SyncDeps, accountId: string): Promise<void> {
  for (const tool of deps.tools) {
    const access = tool.signIn ? await accessOf(deps, accountId, tool.id) : null;
    for (const one of access ? tool.signIn!.opened(access) : [])
      await tool.signIn!.close(access!, one.id).catch((error: unknown) => deps.onError?.(error));
  }
}
