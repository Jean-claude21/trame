import { doneOf, doneOption, isDone, type TableField } from './table.ts';

/**
 * The day and the aims of a person (spec 106), read from their lists and never kept apart. One pure
 * reading for the home page, the morning message and every assistant, so that all say the same.
 */

/** A figure that must reach another one of the same entry; `down`: by going under it. */
export interface Toward {
  field: string;
  down?: boolean | undefined;
}
export interface DayField extends TableField {
  default?: unknown;
  max?: number | undefined;
  unit?: string | undefined;
  toward?: Toward | undefined;
}
export interface DayType {
  id: string;
  spaceId: string;
  name: string;
  fields: DayField[];
  /** What it is to the person, as understood; left out when nothing was. */
  roles?: string[] | undefined;
  /** The person said so themselves. */
  sure?: boolean | undefined;
}
export interface DayEntry {
  id: string;
  typeId: string;
  values: Record<string, unknown>;
}

/** A late thing is said for a month: later, it is no longer news. */
export const LATE_DAYS = 30;
/** What is looked at before it is due. */
export const SOON_DAYS = 3;
export const MOST_PRIORITIES = 3;
/** From here, moving it once more is not the answer. */
export const PUSHED = 3;

export type Reason =
  | { code: 'late'; days: number }
  | { code: 'today' }
  | { code: 'soon'; days: number }
  | { code: 'aim'; title: string }
  | { code: 'pushed'; times: number };

export interface Doable {
  id: string;
  spaceId: string;
  typeId: string;
  title: string;
  list: string;
  /** The day, and the hour when it has one. */
  on: string | null;
  at: string | null;
  /** Days until it; below zero when late. */
  days: number | null;
  /** What writing « done » means here. */
  done: { key: string; value: unknown };
  /** Where another day is written; null when the list has no date. */
  date: string | null;
  aim: { id: string; title: string } | null;
  pushed: number;
  reasons: Reason[];
}

export type Progress =
  | {
      by: 'figure';
      now: number;
      target: number;
      unit: string | null;
      currency: string | null;
      /** Between 0 and 1; null when it goes down: where it began is not known. */
      share: number | null;
      reached: boolean;
    }
  | { by: 'done'; now: number; target: number; share: number };

export interface AimedAt {
  id: string;
  spaceId: string;
  typeId: string;
  title: string;
  list: string;
  on: string | null;
  days: number | null;
  done: { key: string; value: unknown } | null;
  progress: Progress | null;
  next: { id: string; title: string } | null;
  /** Things to do still open. */
  open: number;
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000);
const titleOf = (values: Record<string, unknown>) =>
  String(values.title || values.text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
const idsIn = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : typeof value === 'string' && value ? [value] : [];

/** The date that says when: an end first, never the day the entry was made. */
export const dayField = <F extends DayField>(fields: F[]): F | null =>
  fields.find((f) => f.kind === 'date' && f.deadline) ??
  fields.find((f) => f.kind === 'date' && f.default !== 'today') ??
  null;

const closes = (fields: DayField[]) => {
  const field = doneOf(fields);
  return field && { key: field.key, value: field.kind === 'checkbox' ? true : doneOption(field) };
};
/** A figure that says how far it is. */
const followed = (f: DayField) => Boolean(f.toward || (f.kind === 'number' && f.max));

/**
 * What each list is to the day. A aim is aimed at over time and followed: by a figure, a date, or the
 * things done for it. Aimed at and done one by one, like requests sent, it is to do; aimed at and kept,
 * like places to see, it is neither, unless the person says so themselves.
 */
export function dayLists(types: DayType[]): { doable: Set<string>; aimed: Set<string> } {
  const closing = (t: DayType) => Boolean(doneOf(t.fields)) && !t.fields.some((f) => f.toward);
  const served = new Set(
    types
      .filter(closing)
      .flatMap((t) => t.fields.flatMap((f) => (f.kind === 'link' && f.target ? [f.target] : []))),
  );
  const aimed = types.filter((t) => {
    if (t.fields.some((f) => f.toward)) return true;
    if (!t.roles?.includes('aimed')) return false;
    if (t.sure && !t.roles.includes('done')) return true;
    if (t.fields.some(followed) || served.has(t.id)) return true;
    return (
      !t.roles.includes('done') &&
      !t.roles.includes('kept') &&
      t.fields.some((f) => f.kind === 'date' && f.deadline)
    );
  });
  const aims = new Set(aimed.map((t) => t.id));
  return {
    aimed: aims,
    doable: new Set(types.filter((t) => !aims.has(t.id) && isDoable(t)).map((t) => t.id)),
  };
}
/** Something to do: it can be closed, and nothing says it is anything else to the person. */
function isDoable({ fields, roles }: DayType): boolean {
  const close = doneOf(fields);
  if (!close) return false;
  if (roles?.length) return roles.includes('done');
  // Before it is understood, a box beside an amount is more often « paid back » than « done ».
  return (
    close.kind !== 'checkbox' ||
    fields.some((f) => f.kind === 'date' && f.deadline) ||
    !fields.some((f) => f.kind === 'money' || f.kind === 'number')
  );
}

/** Whether it is this person's to do: another one named alone takes it away from them. */
export const isMine = (
  fields: DayField[],
  values: Record<string, unknown>,
  me: string,
): boolean => {
  const named = fields.filter((f) => f.kind === 'person').flatMap((f) => idsIn(values[f.key]));
  return !named.length || named.includes(me);
};

/** Only an end can be late, or the date of something understood as to do. */
export const canBeLate = (field: Pick<DayField, 'deadline'>, roles?: string[] | null) =>
  Boolean(field.deadline || roles?.includes('done'));

/** A number, or an amount with its currency. */
const figure = (value: unknown) => {
  const raw = typeof value === 'object' && value && 'amount' in value ? value.amount : value;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw ? Number(raw) : NaN;
  return Number.isFinite(n) ? n : null;
};
const currencyIn = (value: unknown) =>
  typeof value === 'object' && value && 'currency' in value ? String(value.currency) : null;

/** How far a aim is, by its own figure; null when it has none to hold it against. */
export function figureOf(fields: DayField[], values: Record<string, unknown>): Progress | null {
  for (const f of fields) {
    const other = f.toward && fields.find((x) => x.key === f.toward!.field);
    const target = other ? figure(values[other.key]) : f.kind === 'number' ? (f.max ?? null) : null;
    if (target === null || (!other && target <= 0)) continue;
    const down = Boolean(other && f.toward!.down);
    const now = figure(values[f.key]);
    // Nothing written yet: a figure that climbs begins at zero, one that goes down is not known.
    if (now === null && down) continue;
    const at = now ?? 0;
    return {
      by: 'figure',
      now: at,
      target,
      unit: f.unit ?? other?.unit ?? null,
      currency:
        currencyIn(values[f.key]) ??
        (other && currencyIn(values[other.key])) ??
        f.currency ??
        other?.currency ??
        null,
      share: down || target <= 0 ? null : Math.max(0, Math.min(1, at / target)),
      reached: down ? at <= target : at >= target,
    };
  }
  return null;
}

/** How much of the day is left between what the calendar holds, in minutes. */
export function freeMinutes(
  busy: { from: number; to: number }[],
  now: number,
  end = 21 * 60,
): number {
  let at = now;
  let free = 0;
  for (const b of [...busy].sort((a, c) => a.from - c.from)) {
    if (b.to <= at || b.from >= end) continue;
    free += Math.max(0, b.from - at);
    at = Math.max(at, b.to);
  }
  return free + Math.max(0, end - at);
}

/** Less time, fewer priorities; at least one. */
const roomFor = (free: number | null) =>
  free === null || free >= 180 ? MOST_PRIORITIES : free >= 60 ? 2 : 1;

const weightOf = (doable: Doable, goalIn: number | null) => {
  let weight = 0;
  for (const r of doable.reasons)
    if (r.code === 'late') weight += 70 - Math.min(r.days, 20);
    else if (r.code === 'today') weight += doable.at ? 85 : 80;
    else if (r.code === 'soon') weight += 50 - 5 * r.days;
    else if (r.code === 'aim') weight += goalIn !== null && goalIn <= 30 ? 30 : 20;
  return weight;
};

/** Everything of a person, held against the day it is. */
export function readDay(ask: {
  types: DayType[];
  entries: DayEntry[];
  me: string;
  today: string;
  /** Minutes free today; null when no calendar says it. */
  free: number | null;
  /** How many times each was put off. */
  pushed?: Map<string, number>;
}): { priorities: Doable[]; later: Doable[]; someday: Doable[]; aims: AimedAt[]; reached: number } {
  const types = new Map(ask.types.map((t) => [t.id, t]));
  const lists = dayLists(ask.types);
  const entries = new Map(ask.entries.map((e) => [e.id, e]));
  const aimed = (e: DayEntry | undefined) => e && lists.aimed.has(e.typeId) && titleOf(e.values);
  const linked = (e: DayEntry) =>
    types
      .get(e.typeId)!
      .fields.filter((f) => f.kind === 'link')
      .flatMap((f) => idsIn(e.values[f.key]))
      .flatMap((id) => entries.get(id) ?? []);
  /** The aim it serves, by its own link or through what it belongs to. */
  const goalOf = (e: DayEntry) => {
    const near = linked(e);
    return near.find(aimed) ?? near.flatMap(linked).find(aimed) ?? null;
  };

  const open: Doable[] = [];
  const serving = new Map<string, { done: number; open: Doable[] }>();
  for (const e of ask.entries) {
    const type = types.get(e.typeId);
    if (!type || !lists.doable.has(type.id)) continue;
    const title = titleOf(e.values);
    if (!title) continue;
    const aim = goalOf(e);
    const held = aim && (serving.get(aim.id) ?? { done: 0, open: [] });
    if (aim && held) serving.set(aim.id, held);
    if (isDone(doneOf(type.fields)!, e.values)) {
      if (held) held.done++;
      continue;
    }
    const field = dayField(type.fields);
    const when =
      field && typeof e.values[field.key] === 'string' ? String(e.values[field.key]) : '';
    const days = when ? daysBetween(ask.today, when) : null;
    const pushed = ask.pushed?.get(e.id) ?? 0;
    const doable: Doable = {
      id: e.id,
      spaceId: type.spaceId,
      typeId: type.id,
      title,
      list: type.name,
      on: when ? when.slice(0, 10) : null,
      // A day written without its hour is kept at midnight: no hour was said.
      at: when[10] === 'T' && when.slice(11, 16) !== '00:00' ? when.slice(11, 16) : null,
      days,
      done: closes(type.fields)!,
      date: field?.key ?? null,
      aim: aim && { id: aim.id, title: titleOf(aim.values) },
      pushed,
      reasons: [
        ...(days !== null && days < 0 && days >= -LATE_DAYS && canBeLate(field!, type.roles)
          ? [{ code: 'late' as const, days: -days }]
          : []),
        ...(days === 0 ? [{ code: 'today' as const }] : []),
        ...(days !== null && days > 0 && days <= SOON_DAYS
          ? [{ code: 'soon' as const, days }]
          : []),
        // Far away, its aim does not make it of today.
        ...(aim && (days === null || days <= SOON_DAYS)
          ? [{ code: 'aim' as const, title: titleOf(aim.values) }]
          : []),
        ...(pushed >= PUSHED ? [{ code: 'pushed' as const, times: pushed }] : []),
      ],
    };
    held?.open.push(doable);
    if (isMine(type.fields, e.values, ask.me)) open.push(doable);
  }

  const inOrder = (a: Doable, b: Doable) =>
    (a.days ?? 1e6) - (b.days ?? 1e6) ||
    (a.at ?? '').localeCompare(b.at ?? '') ||
    a.title.localeCompare(b.title) ||
    a.id.localeCompare(b.id);
  const aims: AimedAt[] = [];
  let reached = 0;
  for (const e of ask.entries) {
    const type = types.get(e.typeId);
    if (!type || !aimed(e) || !isMine(type.fields, e.values, ask.me)) continue;
    const field = doneOf(type.fields);
    if (field && isDone(field, e.values)) {
      reached++;
      continue;
    }
    const date = dayField(type.fields);
    const on = date && typeof e.values[date.key] === 'string' ? String(e.values[date.key]) : '';
    const held = serving.get(e.id);
    const all = held ? held.done + held.open.length : 0;
    const next = held?.open.sort(inOrder)[0];
    aims.push({
      id: e.id,
      spaceId: type.spaceId,
      typeId: type.id,
      title: titleOf(e.values),
      list: type.name,
      on: on ? on.slice(0, 10) : null,
      days: on ? daysBetween(ask.today, on) : null,
      done: closes(type.fields),
      progress:
        figureOf(type.fields, e.values) ??
        (all ? { by: 'done', now: held!.done, target: all, share: held!.done / all } : null),
      next: next ? { id: next.id, title: next.title } : null,
      open: held?.open.length ?? 0,
    });
  }
  // What can be followed first, then by date.
  const told = (g: AimedAt) => (g.progress || g.on || g.open ? 0 : 1);
  aims.sort(
    (a, b) =>
      told(a) - told(b) ||
      (a.days ?? 1e6) - (b.days ?? 1e6) ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id),
  );

  const goalDays = new Map(aims.map((g) => [g.id, g.days]));
  const nexts = new Set(aims.flatMap((g) => g.next?.id ?? []));
  const weigh = (t: Doable) => weightOf(t, t.aim ? (goalDays.get(t.aim.id) ?? null) : null);
  const urgent = (t: Doable) => t.reasons.some((r) => r.code !== 'aim' && r.code !== 'pushed');
  const priorities = open
    // Of what has no date, only the next step of a aim is worth the day.
    .filter((t) => weigh(t) > 0 && (urgent(t) || nexts.has(t.id)))
    .sort((a, b) => weigh(b) - weigh(a) || inOrder(a, b))
    .slice(0, roomFor(ask.free));
  const first = new Set(priorities.map((t) => t.id));
  const rest = open.filter((t) => !first.has(t.id)).sort(inOrder);
  return {
    priorities,
    later: rest.filter((t) => t.on),
    someday: rest.filter((t) => !t.on),
    aims,
    reached,
  };
}
