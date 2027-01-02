import { createHash } from 'node:crypto';
import { withSystem, type Database, type Scoped } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { entriesNow, listEntries, type Effect, type Entry } from '@trame/entries';
import {
  clockAt,
  dated,
  fieldsOfRule,
  typeOfRule,
  type Routine,
  type RoutineWhat,
} from '@trame/routines';
import type { TableField } from '@trame/contracts';
import { listPeople } from '@trame/spaces';
import { SAID } from '@trame/works';
import { becomes, meets, readBy, type Woken } from './domain.ts';

export type Rule = Omit<Routine, 'what'> & { what: Extract<RoutineWhat, { kind: 'rule' }> };

const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 24);
const day = (at: Date | string) => new Date(at).toISOString().slice(0, 10);

/** What a value is called in a sentence: an amount with its currency, who or what it names. */
function saidOf(
  value: unknown,
  kind: string,
  locale: string,
  names: Map<string, string>,
): string | null {
  const tag = locale === 'en' ? 'en-GB' : 'fr-FR';
  if (value && typeof value === 'object' && 'amount' in value && 'currency' in value) {
    const { amount, currency } = value as { amount: string; currency: string };
    try {
      return new Intl.NumberFormat(tag, { style: 'currency', currency }).format(Number(amount));
    } catch {
      return `${amount} ${currency}`;
    }
  }
  const list = (Array.isArray(value) ? value : [value]).map(String);
  if (kind === 'link' || kind === 'person')
    return (
      list
        .map((id) => names.get(id) ?? '')
        .filter(Boolean)
        .join(', ') || null
    );
  if (kind === 'checkbox') return null;
  return Array.isArray(value) ? list.join(', ') : null;
}

/** Each case with its values in words, beside the values themselves (spec 127). */
async function told(
  db: Database,
  account: Account,
  rule: Rule,
  fields: TableField[],
  woken: Woken[],
): Promise<Woken[]> {
  const ids = (kind: string) => [
    ...new Set(
      fields
        .filter((f) => f.kind === kind)
        .flatMap((f) => woken.flatMap((w) => [w.about[f.key] ?? []].flat().map(String))),
    ),
  ];
  const links = ids('link').slice(0, 2000);
  const names = new Map<string, string>();
  if (links.length)
    for (const e of await entriesNow(db, account, rule.spaceId, links))
      names.set(e.id, titled(e.values));
  if (ids('person').length)
    for (const p of await listPeople(db, rule.spaceId)) names.set(p.id, p.name);
  return woken.map((w) => {
    const said = Object.fromEntries(
      fields.flatMap((f) => {
        const value = w.about[f.key];
        if (value === undefined || value === null) return [];
        const words = saidOf(value, f.kind, account.locale, names);
        return words === null ? [] : [[f.key, words]];
      }),
    );
    return Object.keys(said).length ? { ...w, about: { ...w.about, [SAID]: said } } : w;
  });
}

/** An entry as the conditions and the steps read it: its values, the days it was added and changed. */
function valuesOf(entry: Entry, stored?: Record<string, unknown>, at?: string) {
  const computed = Object.fromEntries(
    Object.entries(entry.values).filter(
      ([k]) => !stored || entry.provenance[k]?.how === 'computed',
    ),
  );
  return {
    ...computed,
    ...stored,
    added_on: day(entry.createdAt),
    changed_on: at ? day(at) : day(entry.updatedAt),
  } as Record<string, unknown>;
}
const titled = (values: Record<string, unknown>) =>
  typeof values.title === 'string' ? values.title.slice(0, 200) : '';
const aboutEntry = (rule: Rule, id: string, values: Record<string, unknown>, url: string) => ({
  ...values,
  id,
  title: titled(values),
  link: `${url}/s/${rule.spaceId}?e=${id}`,
});

/** What the writes of a space since a moment woke of this rule, and how many were looked at. */
async function fromEntries(db: Database, account: Account, rule: Rule, since: Date, url: string) {
  const { when, what } = rule;
  if (when.kind !== 'event' || !when.type) return { seen: 0, woken: [] };
  const { fields, changes } = await withSystem(db, async (c) => ({
    fields: await fieldsOfRule(c, rule.spaceId, when, what),
    changes: (
      await c.query<{ id: string; at: Date; effects: Effect[]; chain: string[] | null }>(
        `select h.id, coalesce(h.decided_at, h.created_at) as at, h.effects, w.chain
         from changes h left join work_units u on u.id = h.unit_id left join works w on w.id = u.work_id
         where h.space_id = $1 and h.state = 'applied' and coalesce(h.decided_at, h.created_at) > $2
         order by 2 limit 2000`,
        [rule.spaceId, since],
      )
    ).rows,
  }));
  interface Move {
    change: (typeof changes)[number];
    id: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown>;
  }
  const moves = changes.flatMap((change) =>
    change.effects.flatMap((e): Move[] =>
      e.kind === 'entry.created'
        ? [{ change, id: e.id, before: null, after: e.after.values }]
        : e.kind === 'entry.updated'
          ? [{ change, id: e.id, before: e.before.values, after: e.after.values }]
          : // Filed in the collection from elsewhere: added there.
            e.kind === 'entry.moved' && e.to === when.type
            ? [{ change, id: e.id, before: null, after: e.after.values }]
            : [],
    ),
  );
  const now = new Map(
    (await entriesNow(db, account, rule.spaceId, [...new Set(moves.map((m) => m.id))]))
      .filter((e) => e.typeId === when.type)
      .map((e) => [e.id, e]),
  );
  const woken: Woken[] = [];
  let seen = 0;
  for (const { change, id, before, after } of moves) {
    const entry = now.get(id);
    if (!entry) continue;
    seen += 1;
    const at = change.at.toISOString();
    const today = clockAt(change.at, rule.timeZone).slice(0, 10);
    const where = what.if.where && dated(what.if.where, today);
    const values = valuesOf(entry, after, at);
    const was = before && valuesOf(entry, before, at);
    if (!becomes(was, values, fields, where, today, when.only)) continue;
    woken.push({
      key: `${change.id}:${id}`,
      title: titled(values),
      about: aboutEntry(rule, id, values, url),
      chain: change.chain ?? [],
      at,
    });
  }
  return { seen, woken: await told(db, account, rule, fields, woken) };
}

/** The entries that meet the conditions now, each one a case named by what the conditions read of it. */
async function atHour(db: Database, account: Account, rule: Rule, now: Date, url: string) {
  const { when, what } = rule;
  const at = now.toISOString();
  const type = typeOfRule(when, what);
  const clock = clockAt(now, rule.timeZone);
  const today = clock.slice(0, 10);
  if (!type)
    return { seen: 1, woken: [{ key: `at:${clock}`, title: '', about: { today }, chain: [], at }] };
  const fields = await withSystem(db, (c) => fieldsOfRule(c, rule.spaceId, when, what));
  const where = what.if.where && dated(what.if.where, today);
  const entries = await listEntries(db, account, rule.spaceId, { type, limit: 5000 });
  const woken = entries.flatMap((entry): Woken[] => {
    const values = valuesOf(entry);
    if (!meets(values, fields, where, today)) return [];
    return [
      {
        key: `${entry.id}:${hash(readBy(where, values))}`,
        title: titled(values),
        about: aboutEntry(rule, entry.id, values, url),
        chain: [],
        at,
      },
    ];
  });
  return { seen: entries.length, woken: await told(db, account, rule, fields, woken) };
}

async function fromMail(db: Database, rule: Rule, since: Date) {
  const { fields, mails } = await withSystem(db, async (c) => ({
    fields: await fieldsOfRule(c, rule.spaceId, rule.when, rule.what),
    mails: (
      await c.query<{ id: string; at: Date } & Record<string, string | Date | null>>(
        `select id, sender as "from", sender_name as name, subject, summary, sent_at as sent, kind, url, created_at as at
         from mail_items where account_id = $1 and created_at > $2 order by created_at limit 1000`,
        [rule.accountId, since],
      )
    ).rows,
  }));
  const woken = mails.flatMap((m): Woken[] => {
    const today = clockAt(m.at, rule.timeZone).slice(0, 10);
    const values = {
      ...{ from: m.from, name: m.name, subject: m.subject, summary: m.summary },
      date: day(m.sent!),
      waits: m.kind === 'reply',
    };
    const { where } = rule.what.if;
    if (!meets(values, fields, where && dated(where, today), today)) return [];
    const title = String(m.subject ?? '').slice(0, 200);
    const about = { ...values, id: m.id, title, link: m.url ?? '' };
    return [{ key: m.id, title, about, chain: [], at: m.at.toISOString() }];
  });
  return { seen: mails.length, woken };
}

/** The ends of the routine it follows: of its works when it is made of rules. */
async function fromEnds(c: Scoped, rule: Rule, since: Date) {
  const { when } = rule;
  if (when.kind !== 'event') return { seen: 0, woken: [] };
  const works = (
    await c.query<{ id: string; name: string; chain: string[]; at: Date }>(
      `select id, name, chain, ended_at as at from works
       where origin = 'routine' and origin_id = $1 and state = 'done' and ended_at > $2
       order by ended_at limit 500`,
      [when.routine, since],
    )
  ).rows;
  return {
    seen: works.length,
    woken: works.map((w): Woken => ({
      key: w.id,
      title: w.name,
      about: { title: w.name, today: day(w.at) },
      chain: w.chain,
      at: w.at.toISOString(),
    })),
  };
}

/** The entry a button is pressed on, as its steps read it; null where the button does not show. */
export async function pressedOn(
  db: Database,
  account: Account,
  rule: Rule,
  entry: Entry,
  now: Date,
  url: string,
): Promise<Omit<Woken, 'key'> | null> {
  const fields = await withSystem(db, (c) => fieldsOfRule(c, rule.spaceId, rule.when, rule.what));
  const today = clockAt(now, rule.timeZone).slice(0, 10);
  const values = valuesOf(entry);
  const { where } = rule.what.if;
  if (!meets(values, fields, where && dated(where, today), today)) return null;
  const [case_] = await told(db, account, rule, fields, [
    {
      key: entry.id,
      title: titled(values),
      about: aboutEntry(rule, entry.id, values, url),
      chain: [],
      at: now.toISOString(),
    },
  ]);
  const { title, about, chain, at } = case_!;
  return { title, about, chain, at };
}

/** Everything that wakes a rule since a moment, or at this hour: the same reading for its trial and for real. */
export async function wokenSince(
  db: Database,
  account: Account,
  rule: Rule,
  since: Date,
  now: Date,
  url: string,
): Promise<{ seen: number; woken: Woken[] }> {
  if (rule.when.kind !== 'event' || rule.when.on === 'press')
    return atHour(db, account, rule, now, url);
  if (rule.when.on === 'mail') return fromMail(db, rule, since);
  if (rule.when.on === 'routine') return withSystem(db, (c) => fromEnds(c, rule, since));
  return fromEntries(db, account, rule, since, url);
}
