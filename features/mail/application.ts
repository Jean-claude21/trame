import { type Database, withAccount, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import type { Originals } from '@trame/files';
import { type Tools, type Tool, listTools, callTool, refreshTool } from '@trame/tools';
import type { MailWay, Kind, Ask } from './domain.ts';

type OwnTool = { name: string; description: string; schema: Record<string, unknown> };
export interface MailDeps {
  db: Database;
  tools: Tools;
  originals: Originals;
  ways: MailWay[];
  /** Trame's own AI, looking only; null when this installation has none. */
  look:
    | ((ask: {
        accountId: string;
        spaceId: string;
        timeZone: string;
        text: string;
        among: string[];
        own: { def: OwnTool; run: (args: Record<string, unknown>) => Promise<string> };
      }) => Promise<void>)
    | null;
}

export interface Box {
  id: string;
  name: string;
  preset: string | null;
  email: string | null;
  state: Tool['state'];
  paused: boolean;
  detail: string | null;
  /** Whether the files of its messages can be brought here. */
  files: boolean;
}
export interface Item {
  id: string;
  spaceId: string;
  box: string;
  messageId: string;
  from: string;
  name: string;
  subject: string;
  date: string;
  url: string | null;
  kind: Kind;
  summary: string;
  draft: string;
  state: 'open' | 'done';
  entry: { id: string; type: string; title: string } | null;
  maybe: { id: string; type: string; title: string }[];
  /** The change it brings, as long as it waits. */
  change: { id: string; values: Record<string, unknown>; before: Record<string, unknown> } | null;
}

export const ITEMS = `select m.id, m.space_id as "spaceId", m.tool_id as box, m.message_id as "messageId",
  m.sender as "from", m.sender_name as name, m.subject, m.sent_at as date, m.url, m.kind, m.summary,
  m.draft, m.state,
  (select jsonb_build_object('id', e.id, 'type', e.type_id, 'title', coalesce(e.values->>'title', ''))
     from entries e where e.id = m.entry_id and e.space_id = m.space_id and e.deleted_at is null) as entry,
  coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'type', e.type_id, 'title', coalesce(e.values->>'title', '')))
     from entries e where e.id = any(m.maybe) and e.space_id = m.space_id and e.deleted_at is null), '[]') as maybe,
  (select jsonb_build_object('id', c.id, 'values', c.ops->0->'values', 'before',
       coalesce((select e.values from entries e where e.id = m.entry_id), '{}'))
     from changes c where c.id = m.change_id and c.state = 'proposed') as change
  from mail_items m`;

/** The mailboxes among what they connected, each with the way to speak to it. */
export async function boxesOf(
  deps: MailDeps,
  account: Account,
): Promise<{ tool: Tool; way: MailWay }[]> {
  return (await listTools(deps.db, account)).flatMap((tool) => {
    const way = deps.ways.find((w) => w.is(tool));
    return way ? [{ tool, way }] : [];
  });
}
export const open = ({ tool }: { tool: Tool }) => !tool.paused && tool.state === 'connected';

export async function settingsOf(db: Database, account: Account) {
  const row = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ rule: string; box: string | null; sortedAt: Date | null }>(
          'select rule, box, sorted_at as "sortedAt" from mail_settings where account_id = $1',
          [account.id],
        )
      ).rows[0],
  );
  return row ?? { rule: '', box: null, sortedAt: null };
}

/** The subject of an answer, as every mailbox writes it. */
export const answering = (subject: string) =>
  (/^(re|rép)\s?:/i.test(subject) ? subject : `Re: ${subject}`).slice(0, 900);

/** One gesture asked of a mailbox by its owner; what is only read leaves no trace. */
export async function ask(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  tool: Tool,
  what: Ask,
  why = '',
): Promise<string> {
  const go = () =>
    callTool(
      deps.db,
      deps.tools,
      account,
      { tool: tool.id, ...what, why },
      { via: 'console', spaceId, agreed: true, whole: true, quiet: !why },
    );
  const answer = await go().catch(async (error: unknown) => {
    // A service that learnt a gesture since it was connected: its list is read again, once.
    if (!(error instanceof AppError) || error.code !== 'tool_action_not_found') throw error;
    await refreshTool(deps.db, deps.tools, account, tool.id);
    return go();
  });
  if (answer.state === 'done') return answer.text;
  throw new AppError('mailbox_refused', 502, {
    box: tool.name,
    words: answer.state === 'failed' ? answer.text.slice(0, 400) : '',
  });
}

export async function boxOf(deps: MailDeps, account: Account, id: string) {
  const box = (await boxesOf(deps, account)).find((b) => b.tool.id === id);
  if (!box) throw new AppError('mailbox_not_found', 404);
  return box;
}

export async function itemOf(deps: MailDeps, account: Account, id: string): Promise<Item> {
  const item = await withAccount(
    deps.db,
    account.id,
    async (c) =>
      (await c.query<Item>(`${ITEMS} where m.id = $1 and m.account_id = $2`, [id, account.id]))
        .rows[0],
  );
  if (!item) throw new AppError('mail_not_found', 404);
  return item;
}

/** The sendings under way or done a moment ago, by the key their screen gave them. */
export const sent = new Map<string, Promise<unknown>>();
