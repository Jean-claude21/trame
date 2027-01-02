import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import { type Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { readEntry, submitChange } from '@trame/entries';
import { dropFile, fileContent, type Originals } from '@trame/files';
import { clockAt, listRoutines } from '@trame/routines';
import { callTool, listCalls, listTools, refreshTool, type Tool, type Tools } from '@trame/tools';
import {
  AT_ONCE,
  Compose,
  FIRST_DAYS,
  FRESH_FOR,
  PAGES,
  MAX_READ,
  MAX_SENT,
  Sending,
  Settings,
  SORT_TOOL,
  Sorted,
  sortingFor,
  words,
  Written,
  WRITE_TOOL,
  writingFor,
  type Ask,
  type Kind,
  type Letter,
  type MailWay,
  type OpenLetter,
} from './domain.ts';
import { TEXTS } from './texts.ts';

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

const ITEMS = `select m.id, m.space_id as "spaceId", m.tool_id as box, m.message_id as "messageId",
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
async function boxesOf(deps: MailDeps, account: Account): Promise<{ tool: Tool; way: MailWay }[]> {
  return (await listTools(deps.db, account)).flatMap((tool) => {
    const way = deps.ways.find((w) => w.is(tool));
    return way ? [{ tool, way }] : [];
  });
}
const open = ({ tool }: { tool: Tool }) => !tool.paused && tool.state === 'connected';

async function settingsOf(db: Database, account: Account) {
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

/** The subject of an answer, as every mailbox writes it. */
const answering = (subject: string) =>
  (/^(re|rép)\s?:/i.test(subject) ? subject : `Re: ${subject}`).slice(0, 900);

/** One gesture asked of a mailbox by its owner; what is only read leaves no trace. */
async function ask(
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

async function boxOf(deps: MailDeps, account: Account, id: string) {
  const box = (await boxesOf(deps, account)).find((b) => b.tool.id === id);
  if (!box) throw new AppError('mailbox_not_found', 404);
  return box;
}

async function itemOf(deps: MailDeps, account: Account, id: string): Promise<Item> {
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

const running = new Map<string, Promise<Sorting>>();
export interface Sorting {
  found: number;
  /** The mailboxes that did not answer. */
  closed: { box: string; words: string }[];
  /** Why the AI could not sort, when it could not. */
  unsorted: string | null;
  /** Messages are left to read: the same request again goes on from there. */
  more: boolean;
}

/** Reads what came in every mailbox and sorts it. Two pages open at once make one reading. */
export async function sortMail(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  from: { timeZone: string; now?: boolean },
): Promise<Sorting> {
  await requireRole(deps.db, account.id, spaceId, 'read');
  const already = running.get(account.id);
  // One reading at a time; whoever connected a mailbox meanwhile has it read right after.
  if (already) {
    const same = await already;
    const { sortedAt: at } = await settingsOf(deps.db, account);
    if (same.unsorted || !at || !(await unread(deps, account, at))) return same;
    return sortMail(deps, account, spaceId, { timeZone: from.timeZone });
  }
  const { rule, sortedAt } = await settingsOf(deps.db, account);
  if (
    !from.now &&
    sortedAt &&
    Date.now() - sortedAt.getTime() < FRESH_FOR &&
    !(await unread(deps, account, sortedAt))
  )
    return { found: 0, closed: [], unsorted: null, more: false };
  const work = sort(deps, account, spaceId, from.timeZone, rule).finally(() =>
    running.delete(account.id),
  );
  running.set(account.id, work);
  return work;
}

/** Whether a mailbox was connected since the last reading began, signed in included: it is not made to wait for the next one. */
const unread = async (deps: MailDeps, account: Account, sortedAt: Date) =>
  withAccount(deps.db, account.id, async (c) =>
    Boolean(
      (
        await c.query(
          'select 1 from tools where account_id = $1 and greatest(created_at, checked_at) > $2 limit 1',
          [account.id, sortedAt],
        )
      ).rowCount,
    ),
  );

async function sort(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  timeZone: string,
  rule: string,
): Promise<Sorting> {
  const { db } = deps;
  // The hour it began, not the one it ended: a mailbox connected in between was not read.
  const { rows } = await db.query<{ began: Date }>('select now() as began');
  const boxes = (await boxesOf(deps, account)).filter(open);
  let more = false;
  const closed: Sorting['closed'] = [];
  if (!boxes.length) return { found: 0, closed, unsorted: null, more: false };
  // Always the same days: a mailbox just added or that was closed for a while catches up, and what is
  // known is left out. A day more: services count days on their own clock.
  const since = new Date(Date.now() - (FIRST_DAYS + 1) * 86_400_000).toISOString().slice(0, 10);
  const each = Math.max(4, Math.floor(AT_ONCE / boxes.length));
  const came = (
    await Promise.all(
      boxes.map(async ({ tool, way }) => {
        try {
          const fresh: Letter[] = [];
          let page: string | null = '';
          for (let n = 0; n < PAGES && page !== null && fresh.length <= each; n += 1) {
            const answer: string = await ask(
              deps,
              account,
              spaceId,
              tool,
              way.list({ since, words: '', limit: 50, ...(page ? { page } : {}) }),
            );
            const letters = way.listed(answer);
            page = way.next(answer);
            const known = await withAccount(
              db,
              account.id,
              async (c) =>
                new Set(
                  (
                    await c.query<{ id: string }>(
                      'select message_id as id from mail_items where tool_id = $1 and message_id = any($2)',
                      [tool.id, letters.map((l) => l.id)],
                    )
                  ).rows.map((r) => r.id),
                ),
            );
            const seen = new Set(fresh.map((l) => l.id));
            fresh.push(...letters.filter((l) => l.id && !known.has(l.id) && !seen.has(l.id)));
          }
          if (fresh.length > each) more = true;
          const read: { tool: Tool; letter: OpenLetter }[] = [];
          for (const l of fresh.slice(0, each)) {
            const letter = way.opened(
              await ask(deps, account, spaceId, tool, way.open(l.id)),
              l.id,
            );
            read.push({
              tool,
              letter: {
                ...letter,
                from: letter.from || l.from,
                name: letter.name || l.name,
                subject: letter.subject || l.subject,
                date: dated(letter.date) ?? dated(l.date) ?? new Date().toISOString(),
                url: letter.url ?? l.url,
              },
            });
          }
          return read;
        } catch (error) {
          // One closed mailbox does not keep the others waiting.
          if (!(error instanceof AppError)) throw error;
          closed.push({ box: tool.id, words: String(error.details?.words ?? error.code) });
          return [];
        }
      }),
    )
  ).flat();
  let sorted = new Map<number, Sorted>();
  if (came.length && deps.look) {
    try {
      sorted = await sortedBy(deps.look, account, spaceId, timeZone, rule, came);
    } catch (error) {
      // Nothing is kept: the next opening tries again.
      return {
        found: 0,
        closed,
        unsorted: error instanceof AppError ? error.code : 'failed',
        more: false,
      };
    }
  }
  for (const [i, { tool, letter }] of came.entries())
    await keep(deps, account, spaceId, tool, letter, sorted.get(i + 1));
  if (closed.length < boxes.length)
    await withSystem(db, (c) =>
      c.query(
        `insert into mail_settings (account_id, sorted_at) values ($1, $2)
         on conflict (account_id) do update set sorted_at = $2`,
        [account.id, rows[0]!.began],
      ),
    );
  return { found: came.length, closed, unsorted: null, more };
}
const dated = (said: string) => {
  const at = Date.parse(said);
  return Number.isNaN(at) ? null : new Date(at).toISOString();
};

async function sortedBy(
  look: NonNullable<MailDeps['look']>,
  account: Account,
  spaceId: string,
  timeZone: string,
  rule: string,
  came: { tool: Tool; letter: OpenLetter }[],
): Promise<Map<number, Sorted>> {
  const sorted = new Map<number, Sorted>();
  await look({
    accountId: account.id,
    spaceId,
    timeZone,
    among: [],
    text: sortingFor({
      rule,
      name: account.name ?? '',
      today: clockAt(new Date(), timeZone).slice(0, 10),
      messages: came.map(({ tool, letter }, i) => ({
        n: i + 1,
        box: tool.name,
        from: `${letter.name} <${letter.from}>`,
        subject: letter.subject,
        date: letter.date,
        text: words(letter.text, MAX_READ),
      })),
    }),
    own: {
      def: SORT_TOOL,
      run: async (args) => {
        const wrong: string[] = [];
        for (const said of Array.isArray(args.messages) ? args.messages : []) {
          const one = Sorted.safeParse(said);
          if (one.success && one.data.n <= came.length) sorted.set(one.data.n, one.data);
          else
            wrong.push(
              `${String((said as { n?: unknown })?.n)}: ${one.error?.issues[0]?.path.join('.') ?? 'n'} ${one.error?.issues[0]?.message ?? 'unknown number'}`,
            );
        }
        const left = came.map((_, i) => i + 1).filter((n) => !sorted.has(n));
        return left.length || wrong.length
          ? `Kept. Hand over again: ${left.join(', ')}. ${wrong.join('; ')}`
          : 'All kept. Stop here.';
      },
    },
  }).catch((error: unknown) => {
    // Cut short after it handed some over: those are kept.
    if (!sorted.size) throw error;
  });
  return sorted;
}

/** Told once new messages of a person are sorted: what was set to begin with one does (spec 104). */
const listeners = new Set<(accountId: string) => void>();
export function onMail(then: (accountId: string) => void): () => void {
  listeners.add(then);
  return () => listeners.delete(then);
}

/** Keeps one message: who, when, its subject, and what the AI said of it; never its words. */
async function keep(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  tool: Tool,
  letter: Letter,
  said: Sorted | undefined,
): Promise<string> {
  const { db } = deps;
  const real = async (id: string) =>
    readEntry(db, account, spaceId, id).then(
      ({ deleted }) => !deleted,
      () => false,
    );
  const entry = said?.entry && (await real(said.entry)) ? said.entry : null;
  const maybe: string[] = [];
  if (!entry) for (const id of new Set(said?.maybe ?? [])) if (await real(id)) maybe.push(id);
  const brings = said?.values && Object.keys(said.values).length ? said.values : null;
  const id = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ id: string }>(
          `insert into mail_items (account_id, space_id, tool_id, message_id, sender, sender_name, subject,
             sent_at, url, kind, summary, draft, entry_id, maybe, brings)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
           on conflict (tool_id, message_id) do update set subject = excluded.subject returning id`,
          [
            account.id,
            spaceId,
            tool.id,
            letter.id,
            letter.from.slice(0, 320),
            letter.name.slice(0, 200),
            letter.subject.slice(0, 900),
            letter.date,
            letter.url ?? null,
            // Left unsorted, it is shown: better one too many than one missed.
            said?.kind ?? 'know',
            said?.summary ?? '',
            said?.kind === 'reply' ? said.draft : '',
            entry ?? (maybe.length === 1 ? maybe[0] : null),
            maybe.length > 1 ? maybe : [],
            brings ? JSON.stringify(brings) : null,
          ],
        )
      ).rows[0]!.id,
  );
  await propose(deps, account, id);
  for (const tell of listeners) tell(account.id);
  return id;
}

/** What a message changes in its entry is put to the person like any other change. */
async function propose({ db }: MailDeps, account: Account, id: string): Promise<void> {
  const item = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ space: string; entry: string; values: unknown; subject: string }>(
          `select space_id as space, entry_id as entry, brings as values, subject from mail_items
           where id = $1 and entry_id is not null and brings is not null and change_id is null`,
          [id],
        )
      ).rows[0],
  );
  if (!item) return;
  // A value the field does not take is no reason to lose the message.
  const change = await submitChange(db, account, item.space, {
    via: 'routine',
    propose: true,
    said: item.subject.slice(0, 200),
    ops: [{ op: 'entry.update', entry: item.entry, values: item.values }],
  }).catch((error: unknown) => {
    if (error instanceof AppError) return null;
    throw error;
  });
  if (change)
    await withSystem(db, (c) =>
      c.query('update mail_items set change_id = $2 where id = $1', [id, change.id]),
    );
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

/** Put away or back, tied to an entry, or its sender silenced. */
export async function patchMail(
  deps: MailDeps,
  account: Account,
  id: string,
  said: Record<string, unknown>,
): Promise<Item> {
  const { db } = deps;
  const item = await itemOf(deps, account, id);
  if (said.state === 'open' || said.state === 'done')
    await withSystem(db, (c) =>
      c.query('update mail_items set state = $2, opened_at = now() where id = $1', [
        id,
        said.state,
      ]),
    );
  if (said.never === true) {
    const { rule } = await settingsOf(db, account);
    const line = TEXTS[account.locale].never(item.from || item.name);
    if (!rule.includes(line))
      await setMail(deps, account, { rule: `${rule}\n${line}`.trim().slice(-2000) });
    await withSystem(db, (c) =>
      c.query(`update mail_items set state = 'done' where account_id = $1 and sender = $2`, [
        account.id,
        item.from,
      ]),
    );
  }
  if (said.entry === null || typeof said.entry === 'string') {
    if (said.entry) await readEntry(db, account, item.spaceId, said.entry);
    await withSystem(db, (c) =>
      c.query(
        `update mail_items set entry_id = $2, maybe = '{}',
           change_id = case when entry_id is distinct from $2 then null else change_id end
         where id = $1`,
        [id, said.entry],
      ),
    );
    await propose(deps, account, id);
  }
  return itemOf(deps, account, id);
}

export async function setMail(deps: MailDeps, account: Account, input: unknown) {
  const parsed = Settings.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_input', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const { rule, box } = parsed.data;
  if (box) await boxOf(deps, account, box);
  await withSystem(deps.db, (c) =>
    c.query(
      `insert into mail_settings (account_id, rule, box) values ($1, coalesce($2, ''), $3)
       on conflict (account_id) do update set rule = coalesce($2, mail_settings.rule),
         box = case when $4 then $3 else mail_settings.box end`,
      [account.id, rule ?? null, box ?? null, box !== undefined],
    ),
  );
  return settingsOf(deps.db, account);
}

/** Puts a file of a message among the files of the space. */
export async function keepFile(deps: MailDeps, account: Account, id: string, n: number) {
  const item = await itemOf(deps, account, id);
  const { tool, way } = await boxOf(deps, account, item.box);
  if (!way.file) throw new AppError('mail_file_elsewhere', 409);
  const file = JSON.parse(
    await ask(deps, account, item.spaceId, tool, way.file(item.messageId, n)),
  ) as { name: string; type: string; content: string };
  const dropped = await dropFile(deps.db, deps.originals, account, item.spaceId, {
    name: file.name,
    mime: file.type,
    bytes: new Uint8Array(Buffer.from(file.content, 'base64')),
  });
  if ('duplicate' in dropped) return { file: dropped.duplicate, name: file.name, known: true };
  const change = await submitChange(deps.db, account, item.spaceId, {
    via: 'console',
    said: item.subject.slice(0, 200),
    ops: [{ op: 'file.add', upload: dropped.upload }],
  });
  const added = change.effects.find((e) => e.kind === 'file.added');
  return { file: added?.id ?? null, name: file.name, known: false };
}

/** The sendings under way or done a moment ago, by the key their screen gave them. */
const sent = new Map<string, Promise<unknown>>();

/** Sends a message from the mailbox named, now or at a time; its files are read as it leaves. */
export async function sendMail(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<unknown> {
  const parsed = Sending.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_mail', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const ofScreen = parsed.data.key && `${account.id} ${parsed.data.key}`;
  if (!ofScreen) return leave(deps, account, spaceId, parsed.data);
  const same = sent.get(ofScreen);
  if (same) return same;
  const leaving = leave(deps, account, spaceId, parsed.data);
  sent.set(ofScreen, leaving);
  setTimeout(() => sent.delete(ofScreen), 10 * 60_000).unref();
  // Refused, nothing left: the same screen may try again.
  leaving.catch(() => sent.delete(ofScreen));
  return leaving;
}

async function leave(deps: MailDeps, account: Account, spaceId: string, said: Sending) {
  const { db } = deps;
  await requireRole(db, account.id, spaceId, 'apply');
  const { tool, way } = await boxOf(deps, account, said.box);
  if (!open({ tool })) throw new AppError('mailbox_closed', 409, { box: tool.name });
  const item = said.item ? await itemOf(deps, account, said.item) : null;
  // An answer belongs to the mailbox that received: another one does not hold the conversation.
  if (item && item.box !== said.box) throw new AppError('invalid_mail', 400, { path: 'box' });
  if (!item && !said.to.length) throw new AppError('invalid_mail', 400, { path: 'to' });
  let size = 0;
  for (const id of said.files) {
    size += (await fileContent(db, deps.originals, account, spaceId, id)).bytes.length;
    if (size > MAX_SENT) throw new AppError('files_too_large', 413, { max: MAX_SENT });
  }
  const what = way.send({
    to: said.to,
    cc: said.cc,
    subject: said.subject || (item ? answering(item.subject) : ''),
    body: said.body,
    ...(item ? { answers: item.messageId } : {}),
    attachments: said.files.map((id) => ({
      filename: `{file:${id}:name}`,
      mimeType: `{file:${id}:type}`,
      content: `{file:${id}:content}`,
    })),
  });
  const why = TEXTS[account.locale]
    .send(said.to[0] ?? (item?.name || item?.from || ''))
    .slice(0, 120);
  const done = () =>
    item &&
    withSystem(db, (c) => c.query(`update mail_items set state = 'done' where id = $1`, [item.id]));
  if (said.at) {
    const change = await submitChange(db, account, spaceId, {
      via: 'console',
      said: why,
      ops: [
        {
          op: 'routine.create',
          routine: {
            when: { kind: 'moments', moments: [{ at: said.at }] },
            what: { kind: 'act', name: why, tool: tool.id, ...what },
            timeZone: said.timeZone,
          },
        },
      ],
    });
    await done();
    return { state: 'scheduled', at: said.at, change: change.id, box: tool.name };
  }
  await ask(deps, account, spaceId, tool, what, why);
  await done();
  return { state: 'sent', box: tool.name };
}

/** The AI writes: whom to, the words, and the files it found for it. Nothing leaves. */
export async function writeMail(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  timeZone: string,
  input: unknown,
): Promise<Omit<Written, 'files'> & { files: { id: string; name: string }[] }> {
  if (!deps.look) throw new AppError('assistant_unavailable', 409);
  const parsed = Compose.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_input', 400, { path: parsed.error.issues[0]?.path.join('.') });
  await requireRole(deps.db, account.id, spaceId, 'read');
  const { said, item: id, body } = parsed.data;
  const answered = id ? await openMail(deps, account, id) : null;
  let written: Awaited<ReturnType<typeof writeMail>> | null = null;
  await deps
    .look({
      accountId: account.id,
      spaceId,
      timeZone,
      among: [],
      text: writingFor({
        said,
        body,
        name: account.name ?? '',
        today: clockAt(new Date(), timeZone).slice(0, 10),
        answered: answered && {
          from: `${answered.item.name} <${answered.item.from}>`,
          subject: answered.item.subject,
          text: words(answered.text || answered.item.summary, 6000),
          entry: answered.item.entry?.id ?? null,
        },
      }),
      own: {
        def: WRITE_TOOL,
        run: async (args) => {
          const one = Written.safeParse(args);
          if (!one.success)
            return `Not kept: ${one.error.issues[0]?.path.join('.')} ${one.error.issues[0]?.message}. Hand it over again.`;
          const files: { id: string; name: string }[] = [];
          for (const file of new Set(one.data.files)) {
            const real = await fileContent(deps.db, deps.originals, account, spaceId, file).catch(
              () => null,
            );
            if (!real)
              return `Not kept: no file ${file}. Give the id of a file that find showed, or none, and do not write that it is joined.`;
            files.push({ id: file, name: real.name });
          }
          written = { ...one.data, files };
          return 'Kept. Stop here.';
        },
      },
    })
    .catch((error: unknown) => {
      if (!written) throw error;
    });
  if (!written) throw new AppError('mail_not_written', 502);
  return written;
}
