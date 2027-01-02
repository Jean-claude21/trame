import { type Database, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { doorReason, Together } from './domain.ts';
import { type Tools, rowOf, vaultOf, STATE_CONTEXT, listTools } from './application.ts';
import { inTurn, linkOf, refreshTool, addTool } from './plugging.ts';

/** Where to send the person to sign in; null when the tool opened without. */
export async function beginSignIn(
  db: Database,
  tools: Tools,
  account: Account,
  id: string,
  back: string,
  /** The others opened by the same agreement (spec 084). */
  also: string[] = [],
): Promise<{ url: string | null }> {
  const row = await rowOf(db, account, id);
  const others = await Promise.all(also.map((other) => rowOf(db, account, other)));
  const safeBack = back.startsWith('/') && !back.startsWith('//') ? back : '/';
  const state = vaultOf(tools).seal(
    JSON.stringify({
      a: account.id,
      t: id,
      w: also,
      e: Date.now() + 15 * 60 * 1000,
      b: safeBack,
    }),
    STATE_CONTEXT,
  );
  try {
    const url = await inTurn(id, () =>
      tools.door.begin(
        linkOf(db, tools, row),
        state,
        others.map((o) => o.address),
      ),
    );
    if (!url) for (const each of [id, ...also]) await refreshTool(db, tools, account, each);
    return { url };
  } catch (error) {
    throw new AppError('tool_sign_in_failed', 502, { reason: doorReason(error) });
  }
}

/**
 * Several services of one account, by one agreement (spec 084): those missing are added, those already
 * open are left as they are.
 */
export async function connectTogether(
  db: Database,
  tools: Tools,
  account: Account,
  input: unknown,
): Promise<{ url: string | null }> {
  const parsed = Together.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_tool', 400, { path: 'presets' });
  const offers = [...new Set(parsed.data.presets)].map((id) => {
    const offer = tools.offered.find((o) => o.id === id);
    if (!offer?.account || offer.auth !== 'oauth')
      throw new AppError('invalid_tool', 400, { path: `presets: ${id}` });
    if (!offer.ready) throw new AppError('tools_unavailable', 409);
    return offer;
  });
  if (new Set(offers.map((o) => o.account)).size > 1)
    throw new AppError('invalid_tool', 400, { path: 'presets: one account at a time' });
  const mine = await listTools(db, account);
  const ids: string[] = [];
  for (const o of offers) {
    const had = mine.find((t) => t.preset === o.id && t.address === o.address);
    if (had?.state === 'connected') continue;
    const tool =
      had ??
      (await addTool(db, tools, account, {
        name: o.name,
        address: o.address,
        auth: 'oauth',
        preset: o.id,
      }));
    ids.push(tool.id);
  }
  const [first, ...others] = ids;
  return first ? beginSignIn(db, tools, account, first, parsed.data.back, others) : { url: null };
}

/**
 * The service sends the person back here. The one who comes back must be the one who left: a link
 * someone else started would hand them this person's access.
 */
export async function finishSignIn(
  db: Database,
  tools: Tools,
  account: Account,
  answer: URLSearchParams,
): Promise<{ back: string; ok: boolean }> {
  let claim: { a: string; t: string; w?: string[]; e: number; b: string };
  try {
    claim = JSON.parse(vaultOf(tools).open(answer.get('state') ?? '', STATE_CONTEXT));
  } catch {
    throw new AppError('tool_state_invalid', 400);
  }
  if (claim.e < Date.now() || claim.a !== account.id) throw new AppError('tool_state_invalid', 400);
  if (!answer.get('code')) return { back: claim.b, ok: false };
  try {
    const row = await rowOf(db, account, claim.t);
    const link = linkOf(db, tools, row);
    await inTurn(claim.t, () => tools.door.finish(link, answer));
    const from = linkOf(db, tools, await rowOf(db, account, claim.t));
    for (const other of claim.w ?? []) {
      // One removed meanwhile does not stop the others.
      const to = await rowOf(db, account, other).catch(() => null);
      if (to) await inTurn(other, () => tools.door.share(from, linkOf(db, tools, to)));
    }
  } catch {
    return { back: claim.b, ok: false };
  }
  const opened = await Promise.allSettled(
    [claim.t, ...(claim.w ?? [])].map((id) => refreshTool(db, tools, account, id)),
  );
  // Each says its own trouble on its line; the way back tells whether all of them opened.
  return {
    back: claim.b,
    ok: opened.every((o) => o.status === 'rejected' || o.value.state === 'connected'),
  };
}
