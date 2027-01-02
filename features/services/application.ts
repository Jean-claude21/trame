import { type TableField, whereEntries } from '@trame/contracts';
import { AppError, type Database, withSystem } from '@trame/platform';
import { type Account, accountById } from '@trame/accounts';
import { listSpaces, requireRole } from '@trame/spaces';
import { type Type, type Field, readStructure } from '@trame/structure';
import {
  checkValue,
  type Field as Shape,
  listEntries,
  MAX_ENTRIES,
  submitChange,
} from '@trame/entries';
import { clockAt, type Served } from '@trame/routines';
import { listTools } from '@trame/tools';
import {
  type Row,
  fitted,
  at,
  plain,
  dataIn,
  rowsOf,
  MAX_ROWS,
  uniqueIn,
  keyOf,
  settle,
  filled,
} from './domain.ts';
import { TEXTS } from './texts.ts';
import {
  type Work,
  type Bring,
  type Act,
  type ServicesDeps,
  digest,
  days,
  send,
  reasonOf,
} from './sending.ts';

/** What it costs is told by routine; the limit is said in euros a month. */
const paying = (work: Work, what: Bring | Act) => ({
  id: work.routineId,
  name: what.name,
  ...(what.monthly === undefined ? {} : { monthly: Math.round(what.monthly * 1e6) }),
});

/** What a row was brought by: the same service and the same gesture, even connected anew. */
async function sourceOf(
  { db, tools }: ServicesDeps,
  account: Account,
  what: Pick<Bring, 'tool' | 'action' | 'input'>,
): Promise<string> {
  const tool = (await listTools(db, account)).find((t) => t.id === what.tool);
  if (!tool) throw new AppError('tool_not_found', 404);
  const carrier = tools.offered.find(
    (o) => o.address === tool.address && o.carrier?.action === what.action,
  )?.carrier;
  const inner = carrier?.about(what.input)?.name;
  return [tool.address.slice(0, 200), what.action.slice(0, 100), inner?.slice(0, 100)]
    .filter(Boolean)
    .join(' ');
}

/** The values a row gives, each as its field takes it. */
function valuesOf(type: Type, what: Bring, row: Row, timeZone: string): Record<string, unknown> {
  const clock = (when: Date) => clockAt(when, timeZone);
  const values: Record<string, unknown> = {};
  for (const [key, path] of Object.entries(what.map)) {
    const field = type.fields.find((f) => f.key === key);
    const value = field && fitted(field as never, at(row, path), clock);
    const kept = value === undefined ? undefined : checkValue(field as Field as Shape, value);
    if (kept !== undefined) values[key] = kept;
  }
  return values;
}

/** A row without a collection: its words, for the quick notes. */
const noteOf = (what: Bring, row: Row): string =>
  Object.entries(what.map)
    .map(([label, path], i) => {
      const said = plain(at(row, path));
      return said && (i ? `${label}: ${said}` : said);
    })
    .filter(Boolean)
    .join('\n')
    .slice(0, 4000);

export interface Brought {
  made: number;
  updated: number;
  asked: number;
  known: number;
  /** Rows without what every entry needs. */
  skipped: number;
  /** Those they asked to be told of, each in a line. */
  met: string[];
}

/** A line for each row that meets what they asked to be told of. */
function metBy(
  fields: TableField[],
  tell: Bring['tell'],
  today: string,
  rows: Record<string, unknown>[],
): string[] {
  const field = tell && fields.find((f) => f.key === tell.field);
  if (!field) return [];
  const entries = rows.map((values, i) => ({ id: String(i), values }));
  return whereEntries(entries, fields, { match: 'all', rules: [tell] }, today).map(({ values }) => {
    const v = values[field.key] as { amount?: unknown; currency?: unknown } | string | number;
    const said =
      v && typeof v === 'object' ? `${v.amount} ${v.currency ?? ''}`.trim() : String(v ?? '');
    return [values.title, `${field.label} ${said}`].filter(Boolean).join(' : ');
  });
}

/** One at a time for a collection: two runs at once would write the same rows twice. */
const turns = new Map<string, Promise<unknown>>();
async function inTurn<T>(id: string, run: () => Promise<T>): Promise<T> {
  const before = turns.get(id) ?? Promise.resolve();
  const mine = before.catch(() => undefined).then(run);
  turns.set(id, mine);
  try {
    return await mine;
  } finally {
    if (turns.get(id) === mine) turns.delete(id);
  }
}

/** Writes what an answer holds, once each, through the single pipe. */
export async function keepRows(
  db: Database,
  account: Account,
  work: Work,
  what: Bring,
  source: string,
  answer: string,
): Promise<Brought> {
  const { spaceId } = work;
  const data = dataIn(answer);
  const rows = rowsOf(data, what.list).slice(0, MAX_ROWS);
  if (what.list && !Array.isArray(at(data, what.list))) throw new AppError('service_no_rows', 422);
  const [{ types }, spaces] = await Promise.all([
    readStructure(db, account, spaceId),
    what.type ? [] : listSpaces(db, account),
  ]);
  const place = what.type ?? spaces.find((s) => s.id === spaceId)?.captureTypeId;
  const type = types.find((t) => t.id === place);
  if (!type) throw new AppError('type_not_found', 404);
  const unique = what.unique ?? uniqueIn(rows);
  const words = type.fields.find((f) => f.kind === 'text' && f.long);
  const all = rows.map((row) => {
    const note = what.type ? '' : noteOf(what, row);
    const values = what.type
      ? valuesOf(type, what, row, work.timeZone)
      : {
          ...(words ? { [words.key]: note } : {}),
          title: note.split('\n')[0]!.slice(0, 200),
        };
    return { key: keyOf(row, unique, digest), values };
  });
  const full = all.filter(
    ({ values }) => values.title || !type.fields.some((f) => f.key === 'title'),
  );

  return inTurn(place!, async () => {
    const [known, held] = await Promise.all([
      withSystem(db, (c) =>
        c.query<{ key: string; entry: string | null }>(
          `select b.row_key as key, b.entry_id as entry from brought b left join changes ch on ch.id = b.change_id
           where b.space_id = $1 and b.type_id = $2 and b.source = $3 and ch.state is distinct from 'undone'`,
          [spaceId, type.id, source],
        ),
      ),
      listEntries(db, account, spaceId, { type: type.id, limit: MAX_ENTRIES }),
    ]);
    const fate = settle(
      full,
      new Map(known.rows.map((k) => [k.key, k.entry])),
      held.map((e) => ({ id: e.id, values: e.values })),
      what,
    );
    const today = days(work).today;
    const fixed = filled(what.set, days(work));
    const create = ({ values }: { values: Record<string, unknown> }) => ({
      op: 'entry.create' as const,
      id: crypto.randomUUID(),
      type: type.id,
      today,
      values: { ...fixed, ...values },
    });
    const remember = async (
      list: { key: string; entry: string | null }[],
      change: string | null,
    ) => {
      if (list.length)
        await withSystem(db, (c) =>
          c.query(
            `insert into brought (space_id, type_id, source, row_key, entry_id, change_id)
             select $1, $2, $3, k, e, $6 from unnest($4::text[], $5::uuid[]) as t(k, e)
             on conflict (space_id, type_id, source, row_key)
             do update set entry_id = excluded.entry_id, change_id = excluded.change_id, seen_at = now()`,
            [spaceId, type.id, source, list.map((l) => l.key), list.map((l) => l.entry), change],
          ),
        );
    };
    const write = async (
      list: { key: string; values: Record<string, unknown> }[],
      more: { op: 'entry.update'; entry: string; values: Record<string, unknown> }[],
      propose: boolean,
    ) => {
      const made = list.map(create);
      if (!made.length && !more.length) return;
      const change = await submitChange(db, account, spaceId, {
        via: 'routine',
        said: what.name,
        propose,
        ops: [...made, ...more],
      });
      const applied = change.state === 'applied';
      await remember(
        list.map(({ key }, i) => ({ key, entry: applied ? made[i]!.id : null })),
        change.id,
      );
    };
    await write(
      fate.create,
      fate.update.map((u) => ({ op: 'entry.update' as const, ...u })),
      false,
    );
    await write(fate.ask, [], true);
    await remember(fate.link, null);
    return {
      made: fate.create.length,
      updated: fate.update.length,
      asked: fate.ask.length,
      known: fate.known,
      skipped: rows.length - full.length,
      met: metBy(type.fields, what.tell, today, [
        ...fate.create.map(({ values }) => ({ ...fixed, ...values })),
        ...fate.update.map((u) => ({ ...held.find((e) => e.id === u.entry)?.values, ...u.values })),
      ]),
    };
  });
}

async function bring(
  deps: ServicesDeps,
  account: Account,
  work: Work,
  what: Bring,
): Promise<Served> {
  const input = filled(what.input, days(work));
  const source = await sourceOf(deps, account, { ...what, input });
  const answer = await send(
    deps,
    account,
    work.spaceId,
    { ...what, input },
    'routine',
    paying(work, what),
  );
  if (answer.state !== 'done')
    return failed(account, work, what, answer.state === 'failed' ? answer.text : 'refused');
  const kept = await keepRows(deps.db, account, work, what, source, answer.text);
  const t = TEXTS[account.locale];
  const lines = [
    kept.made ? t.made(kept.made) : null,
    kept.updated ? t.updated(kept.updated) : null,
    kept.asked ? t.asked(kept.asked) : null,
  ].filter((l) => l !== null);
  // Asked to be told of some rows only: the others come in without a word.
  const quiet = what.tell && !kept.met.length;
  if (lines.length && quiet) return { state: 'sent', detail: null, written: null };
  if (!lines.length)
    return {
      state: 'nothing',
      // Rows came and none could be written: the person set the fields wrong, or the service changed.
      detail: kept.skipped && !kept.known ? 'service_no_title' : null,
      written: null,
    };
  return {
    state: 'sent',
    detail: null,
    written: {
      subject: what.name,
      lines: what.tell ? kept.met : lines,
      path: what.type ? `/c/${what.type}` : '',
    },
  };
}

function failed(account: Account, _work: Work, what: Bring | Act, text: string): Served {
  const t = TEXTS[account.locale];
  const detail = reasonOf(text);
  if (detail === 'service_credit' || detail === 'service_limit')
    return {
      state: 'failed',
      detail,
      stops: true,
      written: {
        subject: t.stopped(what.name),
        lines: [t.stopped(what.name), detail === 'service_credit' ? t.noCredit : t.atLimit],
        path: `/settings?tab=${detail === 'service_credit' ? 'plan' : 'routines'}`,
      },
    };
  return {
    state: 'failed',
    detail,
    // A thing that did not leave is said; what could not be read today will be tomorrow.
    written:
      what.kind === 'act'
        ? {
            subject: t.notDone(what.name),
            lines: [t.notDone(what.name), t.why],
            path: '/settings?tab=routines',
          }
        : null,
  };
}

async function act(deps: ServicesDeps, account: Account, work: Work, what: Act): Promise<Served> {
  const { db } = deps;
  const input = filled(what.input, days(work));
  const answer = await send(
    deps,
    account,
    work.spaceId,
    { ...what, input },
    'routine',
    paying(work, what),
  );
  if (answer.state !== 'done')
    return failed(account, work, what, answer.state === 'failed' ? answer.text : 'refused');
  const t = TEXTS[account.locale];
  let detail: string | null = null;
  if (what.after)
    // It left: an entry that cannot follow does not make it a failure, nor send it again.
    await submitChange(db, account, work.spaceId, {
      via: 'routine',
      said: what.name,
      ops: [
        {
          op: 'entry.update',
          entry: what.after.entry,
          values: filled(what.after.values, days(work)),
        },
      ],
    }).catch(() => {
      detail = 'service_entry_not_changed';
    });
  return {
    state: 'sent',
    detail,
    written: {
      subject: t.done(what.name),
      lines: [t.done(what.name)],
      path: what.after ? `?e=${what.after.entry}` : '',
    },
  };
}

/** What a routine asks of a service (the port `serve` of the routines). */
export async function serve(
  deps: ServicesDeps,
  { what, ...work }: Work & { what: Bring | Act },
): Promise<Served> {
  const account = await accountById(deps.db, work.accountId);
  if (!account) throw new AppError('forbidden', 403);
  await requireRole(deps.db, account.id, work.spaceId, 'apply');
  try {
    return what.kind === 'bring'
      ? await bring(deps, account, work, what)
      : await act(deps, account, work, what);
  } catch (error) {
    // A thing that could not even leave is told like one that was refused.
    if (what.kind !== 'act' || !(error instanceof AppError)) throw error;
    return { ...failed(account, work, what, error.code), detail: error.code };
  }
}
