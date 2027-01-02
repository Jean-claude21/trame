import { randomUUID, createHash } from 'node:crypto';
import {
  dayLists,
  doneOf,
  freeMinutes,
  readDay,
  type Gap,
  type Worn,
  type DayEntry,
  type DayType,
  type AimedAt,
  type Doable,
  Aim,
  TELL_AIM,
} from '@trame/contracts';
import type { Account } from '@trame/accounts';
import { readEntry, listEntries, submitChange, type Change } from '@trame/entries';
import { AppError, withAccount, type Database } from '@trame/platform';
import { guardType, readStructure, type TypeInput } from '@trame/structure';
import { answerMeaning, rolesOf } from '@trame/understanding';
import {
  aimFor,
  DayAsk,
  DayWord,
  FIRST,
  handsFor,
  heldHands,
  minutesOf,
  movedTo,
  setAt,
  StartInput,
  TELL_HANDS,
  type Hand,
  type Who,
} from './domain.ts';
import { dressEvents, dressOf, spansOf, timeLeft, type HeldEvent } from './drawn.ts';

export interface DayEvent {
  title: string;
  start: string;
  end?: string | null | undefined;
  allDay: boolean;
  place?: string | undefined;
  meet?: string | undefined;
}
export interface DayDeps {
  db: Database;
  /** The person's calendar that day; null when none is connected. */
  events?: (ask: {
    accountId: string;
    day: string;
    timeZone: string;
  }) => Promise<DayEvent[] | null>;
  /** One reading of Trame's AI with one gesture to answer by; absent without an AI. */
  read?: (ask: {
    accountId: string;
    instructions: string;
    text: string;
    tool: { name: string; description: string; schema: Record<string, unknown> };
  }) => Promise<Record<string, unknown> | null>;
  /** What the person's Trame can do now, by name. */
  abilities?: (account: Account) => Promise<{ name: string; does: string }[]>;
}
export interface Day {
  events: (HeldEvent & { look: Worn })[];
  /** Minutes free until the evening; null when no calendar says it. */
  free: number | null;
  /** What is free between two things, with what could be done there; none without a calendar. */
  gaps: Gap[];
  priorities: (Doable & { who: Who | null; how: string })[];
  later: Doable[];
  someday: Doable[];
  aims: AimedAt[];
  reached: number;
  /** What the entries of each list wear. */
  looks: Record<string, Worn>;
  /** Whether there is any list to read: without one, the first question is asked. */
  lists: { doable: boolean; aimed: boolean };
}

/** Entries of one space read for the day. */
const MOST = 5000;
const markOf = (title: string, names: string[]) =>
  createHash('sha256')
    .update(JSON.stringify([title, [...names].sort()]))
    .digest('hex')
    .slice(0, 32);

/** The lists that matter to the day, in every space the person belongs to. */
async function dayTypes(db: Database, account: Account): Promise<DayType[]> {
  const roles = await rolesOf(db, account);
  return withAccount(db, account.id, async (c) => {
    const { rows } = await c.query<DayType>(
      `select t.id, t.space_id as "spaceId", t.name, t.fields from types t
         join members m on m.space_id = t.space_id and m.account_id = $1
       order by t.name, t.id`,
      [account.id],
    );
    return rows.map((t) => ({ ...t, ...roles.get(t.id) }));
  });
}

/** How many times each was moved to a later day, whoever moved it: told by the history alone. */
async function timesPushed(db: Database, account: Account, open: Doable[]) {
  const dated = open.filter((t) => t.date && t.on);
  const times = new Map<string, number>();
  if (!dated.length) return times;
  const rows = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ id: string; times: number }>(
          `select d.id, count(*)::int as times
             from unnest($1::uuid[], $2::uuid[], $3::text[]) as d (id, space_id, key)
             join changes h on h.space_id = d.space_id and h.state = 'applied'
               and h.effects @> jsonb_build_array(jsonb_build_object('kind', 'entry.updated', 'id', d.id))
             cross join lateral jsonb_array_elements(h.effects) ef
            where ef->>'id' = d.id::text and ef->>'kind' = 'entry.updated'
              and left(ef->'before'->'values'->>d.key, 10) < left(ef->'after'->'values'->>d.key, 10)
            group by d.id`,
          [dated.map((t) => t.id), dated.map((t) => t.spaceId), dated.map((t) => t.date)],
        )
      ).rows,
  );
  for (const r of rows) times.set(r.id, r.times);
  return times;
}

/** The person's day and aims, now. Nothing is kept, and no AI is asked. */
export async function myDay(deps: DayDeps, account: Account, input: unknown): Promise<Day> {
  const parsed = DayAsk.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_range', 400);
  const { today, timeZone, now = '00:00' } = parsed.data;
  const { db } = deps;
  const [types, events] = await Promise.all([
    dayTypes(db, account),
    // A calendar that fails never hides the rest of the day.
    deps.events?.({ accountId: account.id, day: today, timeZone }).catch(() => null) ?? null,
  ]);
  const lists = dayLists(types);
  const mine = types.filter((t) => lists.doable.has(t.id) || lists.aimed.has(t.id));
  const wanted = new Set(mine.map((t) => t.id));
  // What stands between a thing to do and its aim, such as a project.
  for (const t of mine)
    for (const f of t.fields)
      if (f.kind === 'link' && f.target && types.some((x) => x.id === f.target))
        wanted.add(f.target);
  const entries: DayEntry[] = (
    await Promise.all(
      types
        .filter((t) => wanted.has(t.id))
        .map((t) => listEntries(db, account, t.spaceId, { type: t.id, limit: MOST })),
    )
  ).flat();

  const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
  const held: HeldEvent[] = (events ?? [])
    .map((e) => ({
      title: e.title,
      at: e.allDay ? null : clock.format(new Date(e.start)),
      to: e.allDay || !e.end ? null : clock.format(new Date(e.end)),
      ...(e.place ? { place: e.place } : {}),
      ...(e.meet ? { meet: e.meet } : {}),
    }))
    .sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
  const free = events ? freeMinutes(spansOf(held), minutesOf(now)) : null;
  const ask = { types, entries, me: account.id, today, free };
  const first = readDay(ask);
  // History is read only for what may be shown first.
  const near = [...first.priorities, ...first.later.filter((t) => t.days! <= 3)].slice(0, 60);
  const day = readDay({ ...ask, pushed: await timesPushed(db, account, near) });
  const [hands, dressed] = await Promise.all([
    handsKept(db, account, day.priorities),
    dressOf(db, account, mine),
  ]);
  return {
    ...day,
    priorities: day.priorities.map((t) => ({
      ...t,
      who: hands.get(t.id)?.who ?? null,
      how: hands.get(t.id)?.how ?? '',
    })),
    events: dressEvents(held, dressed.topics),
    ...(events ? timeLeft(held, day, minutesOf(now)) : { free: null, gaps: [] }),
    looks: Object.fromEntries(dressed.lists),
    lists: { doable: lists.doable.size > 0, aimed: lists.aimed.size > 0 },
  };
}

interface KeptHand extends Hand {
  mark: string;
}
async function handsKept(db: Database, account: Account, things: { id: string }[]) {
  const rows = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<KeptHand>(
          `select entry_id as id, who, how, mark from day_hands
            where account_id = $1 and entry_id = any($2::uuid[])`,
          [account.id, things.map((t) => t.id)],
        )
      ).rows,
  );
  return new Map(rows.map((r) => [r.id, r]));
}

/**
 * Who can do the day's first things: asked once of the AI for each title, then kept. Without an AI,
 * or when it names what Trame does not have, it is the person.
 */
export async function dayHands(deps: DayDeps, account: Account, input: unknown): Promise<Hand[]> {
  const { priorities } = await myDay(deps, account, input);
  if (!priorities.length) return [];
  const can = (await deps.abilities?.(account)) ?? [];
  const names = can.map((a) => a.name);
  const kept = await handsKept(deps.db, account, priorities);
  const unread = priorities.filter((t) => kept.get(t.id)?.mark !== markOf(t.title, names));
  if (unread.length && deps.read && can.length) {
    const told = await deps.read({
      accountId: account.id,
      instructions: handsFor(account.locale),
      text: [
        'What Trame has:',
        ...can.map((a) => `- ${a.name}: ${a.does.replace(/\s+/g, ' ').slice(0, 120)}`),
        '',
        'The things:',
        ...unread.map((t, i) => `T${i + 1}: ${t.title} (in « ${t.list} »)`),
      ].join('\n'),
      tool: TELL_HANDS,
    });
    const hands = heldHands(told, unread.map((t) => t.id), names); // prettier-ignore
    await withAccount(deps.db, account.id, (c) =>
      c.query(
        `insert into day_hands (account_id, entry_id, mark, who, how)
         select $1, * from unnest($2::uuid[], $3::text[], $4::text[], $5::text[])
         on conflict (account_id, entry_id) do update
           set mark = excluded.mark, who = excluded.who, how = excluded.how`,
        [
          account.id,
          hands.map((h) => h.id),
          unread.map((t) => markOf(t.title, names)),
          hands.map((h) => h.who),
          hands.map((h) => h.how),
        ],
      ),
    );
    for (const h of hands) kept.set(h.id, { ...h, mark: '' });
  }
  return priorities.map(({ id, title }) => {
    const said = kept.get(id);
    // Said of services they no longer have, it does not hold.
    const holds = said && (!said.mark || said.mark === markOf(title, names));
    return { id, who: holds ? said.who : 'you', how: holds ? said.how : '' };
  });
}

/** Done, or another day: written in the real entry, where it can be undone. */
export async function answerThing(
  db: Database,
  account: Account,
  entryId: string,
  input: unknown,
  via: 'console' | 'chat' = 'console',
): Promise<Change> {
  const word = DayWord.safeParse(input);
  if (!word.success) throw new AppError('invalid_change', 400);
  const type = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<DayType>(
          `select t.id, t.space_id as "spaceId", t.name, t.fields from entries e join types t on t.id = e.type_id
            where e.id = $1 and e.deleted_at is null`,
          [entryId],
        )
      ).rows[0],
  );
  if (!type) throw new AppError('not_found', 404);
  const { entry } = await readEntry(db, account, type.spaceId, entryId);
  const thing = readDay({
    types: [{ ...type, roles: ['done'] }],
    entries: [{ id: entryId, typeId: type.id, values: entry.values }],
    me: account.id,
    today: '2000-01-01',
    free: null,
  });
  const doable = [...thing.priorities, ...thing.later, ...thing.someday][0];
  const answer = word.data;
  const close = doneOf(type.fields);
  if (answer.answer === 'at' && doable?.date && !doable.timed)
    throw new AppError('day_no_hour', 409);
  const moved = (was: unknown) =>
    answer.answer === 'at'
      ? setAt(was, answer.on, answer.at)
      : answer.answer === 'later'
        ? movedTo(was, answer.on)
        : was;
  const values =
    answer.answer === 'done'
      ? doable
        ? { [doable.done.key]: doable.done.value }
        : null
      : doable?.date
        ? { [doable.date]: moved(entry.values[doable.date]) }
        : null;
  if (!values) throw new AppError(close ? 'day_nowhere' : 'day_no_end', 409);
  return submitChange(db, account, type.spaceId, {
    ops: [{ op: 'entry.update', entry: entryId, values }],
    via,
    said: answer.said ?? '',
  });
}

/**
 * An empty start (spec 106): one sentence makes the aim, the lists it needs and the first step, in
 * one Change. A list that is already there is used.
 */
export async function startDay(
  deps: DayDeps,
  account: Account,
  input: unknown,
): Promise<{ change: Change; aim: Aim }> {
  const parsed = StartInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_change', 400);
  const { space, words, today } = parsed.data;
  const { db } = deps;
  const told = await deps
    .read?.({
      accountId: account.id,
      instructions: aimFor(account.locale, today),
      text: words,
      tool: TELL_AIM,
    })
    // Without the AI, their own words are the aim.
    .catch(() => null);
  const aim: Aim = Aim.safeParse(told).data ?? { title: words.slice(0, 120) };
  const text = FIRST[account.locale];
  const here = (await dayTypes(db, account)).filter((t) => t.spaceId === space);
  const lists = dayLists(here);
  const ops: Record<string, unknown>[] = [];
  const meant: [string, string, string[]][] = [];
  const { types } = await readStructure(db, account, space);
  const free = (name: string) => {
    let tried = name;
    for (let n = 2; guardType({ name: tried, fields: [] }, types).verdict === 'taken'; n++)
      tried = `${name} ${n}`;
    return tried;
  };
  const make = (type: TypeInput, roles: string[]) => {
    const id = randomUUID();
    const name = free(type.name);
    ops.push({ op: 'type.create', id, type: { ...type, name }, decision: { keepBoth: name } });
    meant.push([id, type.description ?? '', roles]);
    return id;
  };

  const aimId = randomUUID();
  const unit = aim.unit ? { unit: aim.unit } : {};
  const figures = (now: string, target: string) => [
    {
      key: now,
      label: text.aims.now,
      kind: 'number' as const,
      ...unit,
      toward: { field: target, ...(aim.down ? { down: true } : {}) },
    },
    { key: target, label: text.aims.target, kind: 'number' as const, ...unit },
  ];
  const all = here.filter((t) => lists.aimed.has(t.id));
  const aimed = all.find((t) => t.fields.some((f) => f.toward)) ?? all[0];
  let aims = aimed?.id;
  let keys = { on: 'by', now: 'now', target: 'target' } as Record<string, string | undefined>;
  let money: string | undefined;
  if (!aims) {
    const t = text.aims;
    aims = make(
      {
        name: t.name,
        description: t.description,
        fields: [
          { key: 'title', label: t.title, kind: 'text' },
          { key: 'by', label: t.on, kind: 'date', deadline: true },
          ...figures('now', 'target'),
          { key: 'state', label: t.state, kind: 'choice', options: [...t.states], default: t.states[0], done: t.states[1] }, // prettier-ignore
        ],
      },
      ['aimed'],
    );
  } else {
    const { fields } = aimed!;
    const held = fields.find((f) => f.toward);
    keys = { on: fields.find((f) => f.kind === 'date' && f.deadline)?.key, now: held?.key, target: held?.toward!.field }; // prettier-ignore
    if (held?.kind === 'money') money = held.currency ?? 'EUR';
    // A figure they gave is never lost: their list learns to hold one, in the same Change.
    if (aim.target && !held) {
      const free = (key: string) => (fields.some((f) => f.key === key) ? `${key}_figure` : key);
      keys = { ...keys, now: free('now'), target: free('target') };
      ops.push({
        op: 'type.update',
        type: aims,
        values: { fields: [...fields, ...figures(keys.now!, keys.target!)] },
      });
    }
  }
  const said = (n: number) => (money ? { amount: String(n), currency: money } : n);
  ops.push({
    op: 'entry.create',
    id: aimId,
    type: aims,
    values: {
      title: aim.title,
      ...(aim.on && keys.on ? { [keys.on]: aim.on } : {}),
      ...(aim.target && keys.target ? { [keys.target]: said(aim.target) } : {}),
      ...(typeof aim.now === 'number' && keys.now ? { [keys.now]: said(aim.now) } : {}),
    },
  });
  if (aim.step) {
    const t = text.doables;
    // A list whose things can point to this aim; otherwise one that does.
    const serves = (x: DayType) => x.fields.find((f) => f.kind === 'link' && f.target === aims);
    const doables = here.find((x) => lists.doable.has(x.id) && serves(x));
    const link = doables ? serves(doables)!.key : 'aim';
    const type =
      doables?.id ??
      make(
        {
          name: t.name,
          description: t.description,
          fields: [
            { key: 'title', label: t.title, kind: 'text' },
            { key: 'by', label: t.on, kind: 'date', time: true, deadline: true },
            { key: 'done', label: t.done, kind: 'checkbox' },
            { key: 'aim', label: t.aim, kind: 'link', target: aims },
          ],
        },
        ['done'],
      );
    const date = doables ? doables.fields.find((f) => f.kind === 'date' && f.deadline)?.key : 'by';
    const several = doables && serves(doables)!.multiple;
    ops.push({
      op: 'entry.create',
      type,
      values: {
        title: aim.step,
        ...(date ? { [date]: today } : {}),
        [link]: several ? [aimId] : aimId,
      },
    });
  }
  const change = await submitChange(db, account, space, { ops, via: 'console', said: words });
  // They were asked what they want to reach: what these lists are is their own word.
  if (change.state === 'applied')
    for (const [id, phrase, roles] of meant)
      await answerMeaning(db, account, space, id, { answer: 'mine', phrase, roles });
  return { change, aim };
}
