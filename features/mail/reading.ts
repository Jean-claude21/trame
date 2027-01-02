import { withAccount, type Database, withSystem, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { listRoutines } from '@trame/routines';
import { listCalls } from '@trame/tools';
import { FIRST_DAYS } from './domain.ts';
import {
  type MailDeps,
  boxesOf,
  settingsOf,
  type Item,
  ITEMS,
  type Box,
  open,
  itemOf,
  boxOf,
  ask,
} from './application.ts';
import { dated, keep } from './sorting.ts';

/** Everything the page of the mail shows; `entry`: only what is tied to that one. */
export async function readMail(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  entry?: string | undefined,
) {
  const { db } = deps;
  await requireRole(db, account.id, spaceId, 'read');
  const [boxes, settings, calls, routines] = await Promise.all([
    boxesOf(deps, account),
    settingsOf(db, account),
    entry ? [] : listCalls(db, account),
    entry ? [] : listRoutines(db, account, spaceId),
  ]);
  const wayOf = new Map(boxes.map((b) => [b.tool.id, b.way]));
  await settle(
    db,
    account,
    calls.flatMap((c) => {
      const answers = c.state === 'done' && wayOf.get(c.toolId)?.sent(c.action, c.input)?.answers;
      return answers ? [{ box: c.toolId, message: answers, at: c.createdAt }] : [];
    }),
  );
  const { items, rest } = await withAccount(db, account.id, async (c) => ({
    items: (
      await c.query<Item>(
        `${ITEMS} where m.account_id = $1 and ${entry ? 'm.entry_id = $2' : `m.state = 'open' and m.kind <> 'rest' and $2::text is null`}
         order by m.sent_at desc, m.id limit 200`,
        [account.id, entry ?? null],
      )
    ).rows,
    rest: (
      await c.query<{ n: number }>(
        `select count(*)::int as n from mail_items where account_id = $1 and kind = 'rest'
           and sent_at > now() - interval '${FIRST_DAYS} days'`,
        [account.id],
      )
    ).rows[0]!.n,
  }));
  return {
    boxes: boxes.map(({ tool, way }): Box => ({
      id: tool.id,
      name: tool.name,
      preset: tool.preset,
      email: way.email(tool),
      state: tool.state,
      paused: tool.paused,
      detail: tool.detail,
      files: Boolean(way.file),
    })),
    /** The mailboxes that open by a sign-in; any other is added by its address. */
    offers: deps.tools.offered
      .filter((o) => deps.ways.some((w) => w.is({ kind: 'mcp', preset: o.id, address: o.address })))
      .map(({ id, name, address, ready }) => ({ id, name, address, ready })),
    items,
    rest,
    rule: settings.rule,
    box:
      boxes.find((b) => b.tool.id === settings.box)?.tool.id ??
      boxes.find(open)?.tool.id ??
      boxes[0]?.tool.id ??
      null,
    sortedAt: settings.sortedAt?.toISOString() ?? null,
    writes: Boolean(deps.look),
    sent: calls.flatMap((c) => {
      const sent = wayOf.get(c.toolId)?.sent(c.action, c.input);
      return sent && c.state !== 'refused'
        ? [{ id: c.id, box: c.toolId, state: c.state, at: c.createdAt, ...sent, why: c.why }]
        : [];
    }),
    scheduled: routines.flatMap((r) => {
      if (r.what.kind !== 'act' || r.when.kind !== 'moments' || r.paused) return [];
      const sent = wayOf.get(r.what.tool)?.sent(r.what.action, r.what.input);
      const at = r.when.moments.find((m) => 'at' in m)?.at;
      return sent && at && !r.lastRunAt
        ? [{ id: r.id, box: r.what.tool, at, ...sent, why: r.what.name }]
        : [];
    }),
  };
}

/** What an assistant answered straight from a mailbox waits no more, like what was answered here. */
async function settle(
  db: Database,
  account: Account,
  answered: { box: string; message: string; at: string }[],
) {
  if (!answered.length) return;
  await withSystem(db, (c) =>
    c.query(
      `update mail_items m set state = 'done'
       from jsonb_to_recordset($2::jsonb) as a(box uuid, message text, at timestamptz)
       where m.account_id = $1 and m.tool_id = a.box and m.message_id = a.message
         and m.state = 'open' and a.at > m.opened_at`,
      [account.id, JSON.stringify(answered)],
    ),
  );
}

/** How many messages wait for an answer: the number beside the name of the page. */
/** What the bar shows: the messages to answer, and whether any mailbox is connected at all. */
export async function countMail(
  deps: MailDeps,
  account: Account,
): Promise<{ count: number; boxes: number }> {
  const { db } = deps;
  const boxes = (await boxesOf(deps, account)).length;
  const count = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ n: number }>(
          `select count(*)::int as n from mail_items
           where account_id = $1 and state = 'open' and kind = 'reply'`,
          [account.id],
        )
      ).rows[0]!.n,
  );
  return { count, boxes };
}

/** A message whole, read in its mailbox at this moment. */
export async function openMail(deps: MailDeps, account: Account, id: string) {
  const item = await itemOf(deps, account, id);
  const { tool, way } = await boxOf(deps, account, item.box);
  try {
    const letter = way.opened(
      await ask(deps, account, item.spaceId, tool, way.open(item.messageId)),
      item.messageId,
    );
    return { item, text: letter.text, to: letter.to, files: letter.files, closed: null };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return {
      item,
      text: '',
      to: [],
      files: [],
      closed: String(error.details?.words ?? error.code),
    };
  }
}

/** Looks for words in the mailboxes themselves, beyond what is shown. */
export async function searchMail(deps: MailDeps, account: Account, spaceId: string, said: string) {
  await requireRole(deps.db, account.id, spaceId, 'read');
  const text = said.trim().slice(0, 200);
  if (!text) return { letters: [], closed: [] };
  const closed: string[] = [];
  const letters = await Promise.all(
    (await boxesOf(deps, account)).filter(open).map(async ({ tool, way }) => {
      try {
        const found = way.listed(
          await ask(deps, account, spaceId, tool, way.list({ since: '', words: text, limit: 15 })),
        );
        return found.map((l) => ({ ...l, date: dated(l.date) ?? '', box: tool.id }));
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        closed.push(tool.id);
        return [];
      }
    }),
  );
  return {
    letters: letters.flat().sort((a, b) => b.date.localeCompare(a.date)),
    closed,
  };
}

/** One found by its words becomes an item, to be read, answered and tied like the others. */
export async function takeMail(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  said: { box?: unknown; message?: unknown },
) {
  await requireRole(deps.db, account.id, spaceId, 'read');
  if (typeof said.box !== 'string' || typeof said.message !== 'string')
    throw new AppError('invalid_input', 400, { path: 'message' });
  const { tool, way } = await boxOf(deps, account, said.box);
  const letter = way.opened(
    await ask(deps, account, spaceId, tool, way.open(said.message)),
    said.message,
  );
  const id = await keep(
    deps,
    account,
    spaceId,
    tool,
    { ...letter, date: dated(letter.date) ?? new Date().toISOString() },
    { n: 1, kind: 'rest', summary: '', draft: '', maybe: [] },
  );
  return { id };
}
