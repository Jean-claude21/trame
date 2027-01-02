import { withAccount, AppError, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { readEntry, submitChange } from '@trame/entries';
import { clockAt } from '@trame/routines';
import type { Tool } from '@trame/tools';
import {
  FRESH_FOR,
  FIRST_DAYS,
  AT_ONCE,
  type Letter,
  PAGES,
  type OpenLetter,
  Sorted,
  sortingFor,
  words,
  MAX_READ,
  SORT_TOOL,
} from './domain.ts';
import { type MailDeps, settingsOf, boxesOf, open, ask } from './application.ts';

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
export const dated = (said: string) => {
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
export async function keep(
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
export async function propose({ db }: MailDeps, account: Account, id: string): Promise<void> {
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
