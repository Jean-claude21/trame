import { entryName } from '@trame/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import type {
  Change,
  Entry,
  Field,
  FileItem,
  Person,
  Shown,
  Structure,
  Type,
  Value,
} from '@/shared/data/shapes.ts';
import { routineSentence, routineWhen } from './routines.ts';

const tag = () => (getLocale() === 'fr' ? 'fr-FR' : 'en-GB');

/** A calendar date (`2031-03-12`) as the person reads it, without a time zone shift. */
export function formatDate(value: string): string {
  const [y, mo, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y!, mo! - 1, d!)).toLocaleDateString(tag(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatMoney(value: { amount: string; currency: string }): string {
  return new Intl.NumberFormat(tag(), { style: 'currency', currency: value.currency }).format(
    Number(value.amount),
  );
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(tag(), { hour: '2-digit', minute: '2-digit' });
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(tag(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/**
 * A date value as people read it (spec 022): « 21/12/2026 », « 21/12/2026 09:30 », a range on one
 * day « 21/12/2026 09:30–10:30 », or across days « 21/12/2026 → 24/12/2026 ».
 */
export function formatWhen(value: string): string {
  // An instant of the server is said at this clock; a date kept by the person already is.
  if (value.endsWith('Z'))
    return `${new Date(value).toLocaleDateString(tag())} ${formatTime(value)}`;
  const one = (v: string) => `${formatDate(v)}${v.length > 10 ? ` ${v.slice(11, 16)}` : ''}`;
  const [start = '', end] = value.split('/');
  if (!end) return one(start);
  if (end.slice(0, 10) === start.slice(0, 10) && end.length > 10)
    return `${one(start)}–${end.slice(11, 16)}`;
  return `${one(start)} → ${one(end)}`;
}

type Amount = { amount: string; currency: string };
const isAmount = (v: unknown): v is Amount =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && 'amount' in v;
const DAY_VALUE = /^\d{4}-\d{2}-\d{2}/;

/** An amount with its settings (spec 029): decimals, and a sign when the field says so. */
export function formatAmount(value: Amount, shown: Shown = {}): string {
  return new Intl.NumberFormat(tag(), {
    style: 'currency',
    currency: value.currency,
    ...(shown.decimals !== undefined
      ? {
          minimumFractionDigits: Math.min(shown.decimals, 2),
          maximumFractionDigits: Math.min(shown.decimals, 2),
        }
      : {}),
    ...(shown.signed ? { signDisplay: 'exceptZero' as const } : {}),
  }).format(Number(value.amount));
}

/** A number with its settings: decimals, a percentage (25 → 25 %), a unit. */
export function formatNumber(value: number, shown: Shown = {}): string {
  const digits =
    shown.decimals !== undefined
      ? { minimumFractionDigits: shown.decimals, maximumFractionDigits: shown.decimals }
      : {};
  if (shown.style === 'percent')
    return new Intl.NumberFormat(tag(), { style: 'percent', ...digits }).format(value / 100);
  return `${new Intl.NumberFormat(tag(), digits).format(value)}${shown.unit ? ` ${shown.unit}` : ''}`;
}

/** A date with its display (spec 029): short (as before), long, or relative to today. */
export function formatDateShown(value: string, display: Shown['display']): string {
  if (display === 'relative') {
    const [y, mo, d] = value.slice(0, 10).split('-').map(Number);
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((Date.UTC(y!, mo! - 1, d!) - today) / 86_400_000);
    return new Intl.RelativeTimeFormat(tag(), { numeric: 'auto' }).format(days, 'day');
  }
  if (display === 'long') {
    const [start = ''] = value.split('/');
    const [y, mo, d] = start.slice(0, 10).split('-').map(Number);
    const day = new Date(Date.UTC(y!, mo! - 1, d!)).toLocaleDateString(tag(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return start.length > 10 ? `${day} ${start.slice(11, 16)}` : day;
  }
  return formatWhen(value);
}

/** The display settings of a field, whatever its kind. */
export const shownOf = (field: Field): Shown => field as Shown;

/** A value as text; links and files are shown by their own components. */
export function formatValue(field: Field, value: Value | undefined, people: Person[] = []): string {
  // A box never ticked reads « no », like one unticked: never a blank.
  if (field.kind === 'checkbox') return value === true ? m.value_yes() : m.value_no();
  if (value === undefined) return '';
  switch (field.kind) {
    case 'date':
      return formatDateShown(value as string, field.display);
    case 'money':
      return formatAmount(value as Amount, field);
    case 'number':
      return formatNumber(value as number, field);
    case 'choice':
      return Array.isArray(value) ? (value as string[]).join(', ') : String(value);
    case 'file':
      return m.value_files({ count: (value as unknown[]).length });
    case 'link':
      return m.value_links({ count: Array.isArray(value) ? value.length : 1 });
    case 'person':
      return (Array.isArray(value) ? (value as string[]) : [String(value)])
        .map((id) => people.find((p) => p.id === id)?.name ?? m.person_former())
        .join(', ');
    case 'rollup':
    case 'formula':
      // A computed value shows as the kind of its result (spec 029).
      if (isAmount(value)) return formatAmount(value, field);
      // A share is a percentage, whatever its display (spec 041).
      if (typeof value === 'number')
        return formatNumber(
          value,
          field.kind === 'rollup' && field.op === 'share' ? { ...field, style: 'percent' } : field,
        );
      if (typeof value === 'boolean') return value ? m.value_yes() : m.value_no();
      if (typeof value === 'string' && DAY_VALUE.test(value))
        return formatDateShown(value, field.display);
      return String(value);
    default:
      return String(value);
  }
}

export const isNumeric = (field: Field) =>
  field.kind === 'money' ||
  field.kind === 'number' ||
  field.kind === 'date' ||
  field.kind === 'rollup' ||
  field.kind === 'formula';

/** An entry's name: its title, else its first words (any collection, spec 021). */
export const titleOf = (entry: Pick<Entry, 'values'> & { typeId?: string | null }): string =>
  entryName(entry.values, 60) || m.entry_untitled();

/**
 * A quick note's values in a collection (as the server's `remember`): the text in its first long
 * text field, else in its title.
 */
export function quickValues(type: Type, text: string): Record<string, string> {
  const long = type.fields.find((f) => f.kind === 'text' && f.long);
  const key = long?.key ?? type.fields.find((f) => f.kind === 'text')?.key ?? 'title';
  return { [key]: key === long?.key ? text : text.slice(0, 200) };
}

export const typeById = (structure: Structure, id: string | null): Type | null =>
  (id && structure.types.find((t) => t.id === id)) || null;

/** Who did it, as the screen says it: « Toi » for the person, else the access then the account. */
export function whoOf(change: Change, me: { email: string; name?: string | null }): string {
  if (change.access) return change.access;
  if (!change.actor) return m.who_deleted();
  // A change is signed with the name its author had then, or their e-mail without one.
  return change.actor === me.email || change.actor === me.name ? m.who_you() : change.actor;
}

export const STATE_TEXT: Record<Change['state'], () => string> = {
  proposed: m.state_proposed,
  applied: m.state_applied,
  refused: m.state_refused,
  undone: m.state_undone,
};

export const VIA_TEXT: Record<Change['via'], () => string> = {
  console: m.via_console,
  chat: m.via_chat,
  messenger: m.via_messenger,
  api: m.via_api,
  routine: m.via_routine,
  calendar: m.via_calendar,
  sync: m.via_sync,
};

/** What a Change does, in a few words: « ajoute 3 fiches · Dépense, crée l'app « Finances » ». */
/** What a type change does, against the type as it is now: « ajoute « Artisan », arrête les étapes ». */
function typeChanges(type: Type | null, next: { fields?: Field[] }): string {
  if (!type || !next.fields) return '';
  const now = new Map(type.fields.map((f) => [f.key, f]));
  const keys = new Set(next.fields.map((f) => f.key));
  const said: string[] = [];
  for (const f of next.fields) {
    const before = now.get(f.key);
    if (!before) said.push(m.change_field_added({ label: f.label }));
    else if (before.label !== f.label)
      said.push(m.change_field_renamed({ from: before.label, to: f.label }));
  }
  for (const f of type.fields)
    if (!keys.has(f.key)) said.push(m.change_field_removed({ label: f.label }));
  return said.join(', ');
}

/**
 * A whole place with what goes in it and its reminders (spec 069): what one « yes » makes, said as
 * three things instead of a list cut short.
 */
function wholeSummary(change: Change, structure: Structure): string | null {
  const made = change.ops.flatMap((op) => (op.op === 'type.create' ? [op] : []));
  const filed = change.ops.flatMap((op) =>
    op.op === 'entry.create' || op.op === 'entry.move' ? [op.values as Entry['values']] : [],
  );
  const reminders = change.ops.flatMap((op) => (op.op === 'routine.create' ? [op.routine] : []));
  if (!made.length || !(filed.length || reminders.length)) return null;
  const then: Structure = {
    ...structure,
    types: [
      ...structure.types,
      ...made.map((op) => ({ ...op.type, id: op.id ?? '' }) as unknown as Type),
    ],
  };
  const app = change.ops.find((op) => op.op === 'app.create');
  const parts = [
    app?.op === 'app.create'
      ? m.summary_whole_app({ name: app.app.name, count: made.length })
      : made.length === 1
        ? m.summary_type_create({ name: made[0]!.type.name })
        : m.summary_whole_types({ names: made.map((op) => op.type.name).join(', ') }),
  ];
  if (filed.length)
    parts.push(
      filed.length === 1
        ? m.summary_whole_one({ title: titleOf({ values: filed[0]! }) })
        : m.summary_whole_entries({ count: filed.length }),
    );
  if (reminders.length)
    parts.push(
      m.summary_whole_reminders({
        when: reminders.map((r) => routineWhen(r, then)).join(' ; '),
      }),
    );
  return parts.join(', ');
}

export function summaryOf(change: Change, structure: Structure, files?: FileItem[]): string {
  const whole = wholeSummary(change, structure);
  if (whole) return whole;
  const parts: string[] = [];
  const creates = new Map<string, { count: number; values: Record<string, unknown> }>();
  for (const op of change.ops) {
    if (op.op === 'entry.create') {
      const key = op.type ?? '';
      const seen = creates.get(key);
      creates.set(key, { count: (seen?.count ?? 0) + 1, values: seen?.values ?? op.values });
    }
  }
  for (const [typeId, { count, values }] of creates) {
    const type = typeById(structure, typeId || null);
    // One new entry is named, so whoever decides sees what it is.
    const named = count === 1 && (Boolean(values.title) || Boolean(values.text));
    const title = named ? titleOf({ values: values as Entry['values'] }) : '';
    if (type)
      parts.push(
        title
          ? m.summary_add_named({ title, type: type.name })
          : m.summary_add_entries({ count, type: type.name }),
      );
    else parts.push(title ? m.summary_add_note_named({ title }) : m.summary_add_notes({ count }));
  }
  const effectTitle = (id: string) => {
    const effect = change.effects.find((e) => e.id === id) as
      { before?: { values?: Entry['values'] } } | undefined;
    const values = effect?.before?.values;
    return values ? titleOf({ values }) : null;
  };
  for (const op of change.ops) {
    if (op.op === 'entry.update') {
      const title = effectTitle(op.entry);
      parts.push(title ? m.summary_update_named({ title }) : m.summary_update());
    } else if (op.op === 'entry.move') {
      const type = op.type ? typeById(structure, op.type) : null;
      parts.push(
        m.summary_entry_move({
          title: titleOf({ values: op.values as Entry['values'] }),
          type: type?.name ?? m.summary_new_collection(),
        }),
      );
    } else if (op.op === 'entry.confirm') {
      parts.push(m.summary_entry_confirm({ title: effectTitle(op.entry) || '…' }));
    } else if (op.op === 'entry.delete') {
      const title = effectTitle(op.entry);
      parts.push(title ? m.summary_delete_named({ title }) : m.summary_delete());
    } else if (op.op === 'app.create') parts.push(m.summary_app_create({ name: op.app.name }));
    else if (op.op === 'app.update')
      parts.push(
        m.summary_app_update({
          name: op.values.name ?? structure.apps.find((a) => a.id === op.app)?.name ?? '',
        }),
      );
    else if (op.op === 'app.delete') {
      const before = change.effects.find((e) => e.id === op.app) as
        { before?: { name?: string; app?: { name?: string } } } | undefined;
      const name = structure.apps.find((a) => a.id === op.app)?.name ?? before?.before?.app?.name ?? before?.before?.name; // prettier-ignore
      parts.push(name ? m.summary_app_delete({ name }) : m.summary_app_delete_unnamed());
    } else if (op.op === 'type.copy') parts.push(m.summary_type_copy({ name: op.name }));
    else if (op.op === 'type.create') parts.push(m.summary_type_create({ name: op.type.name }));
    else if (op.op === 'type.update') {
      // Applied, the change keeps the type as it was; waiting, the type as it is now is the before.
      const kept = change.effects.find((e) => e.kind === 'type.updated' && e.id === op.type);
      const before = (kept?.before as Type | undefined) ?? typeById(structure, op.type);
      const detail = typeChanges(before, op.values);
      const name = op.values.name ?? before?.name ?? '';
      parts.push(
        detail ? m.summary_type_update_detail({ name, detail }) : m.summary_type_update({ name }),
      );
    } else if (op.op === 'file.add')
      parts.push(op.name ? m.summary_file_add({ name: op.name }) : m.summary_file_add_unnamed());
    else if (op.op === 'file.version')
      parts.push(
        m.summary_file_version({
          name: op.name ?? files?.find((f) => f.id === op.file)?.name ?? '',
        }),
      );
    else if (op.op === 'file.forget') {
      const name = op.name ?? files?.find((f) => f.id === op.file)?.name;
      parts.push(name ? m.summary_file_forget({ name }) : m.summary_file_forget_unnamed());
    } else if (op.op === 'view.create') parts.push(m.summary_view_create({ name: op.view.name }));
    else if (op.op === 'view.update')
      parts.push(
        m.summary_view_update({
          name: op.values.name ?? structure.views.find((v) => v.id === op.view)?.name ?? '',
        }),
      );
    else if (op.op === 'routine.create')
      parts.push(m.summary_routine_create({ what: routineSentence(op.routine, structure) }));
    else if (op.op === 'routine.update')
      parts.push(
        Object.keys(op.values).join() === 'paused'
          ? op.values.paused
            ? m.summary_routine_pause()
            : m.summary_routine_resume()
          : m.summary_routine_update(),
      );
    else if (op.op === 'routine.delete') parts.push(m.summary_routine_delete());
    else if (op.op === 'access.create')
      parts.push(m.summary_access_create({ name: op.access.name }));
    else if (op.op === 'access.update')
      parts.push(
        Object.keys(op.values).join() === 'paused'
          ? op.values.paused
            ? m.summary_access_pause()
            : m.summary_access_resume()
          : m.summary_access_update(),
      );
    else if (op.op === 'access.revoke') parts.push(m.summary_access_revoke());
    else if (op.op === 'skill.create') parts.push(m.summary_skill_create({ name: op.skill.name }));
    else if (op.op === 'skill.update')
      parts.push(
        m.summary_skill_update({
          name:
            op.values.name ??
            structure.skills.find((s) => s.id === op.skill)?.name ??
            m.summary_skill_gone(),
        }),
      );
    else if (op.op === 'skill.delete')
      parts.push(
        m.summary_skill_delete({
          name: structure.skills.find((s) => s.id === op.skill)?.name ?? m.summary_skill_gone(),
        }),
      );
    else if (op.op === 'view.delete')
      parts.push(
        m.summary_view_delete({
          name: structure.views.find((v) => v.id === op.view)?.name ?? m.summary_view_gone(),
        }),
      );
  }
  const shown = parts.slice(0, 3).join(', ');
  return parts.length > 3 ? m.summary_more({ text: shown, count: parts.length - 3 }) : shown;
}

/** « 9 janvier », with its year when asked. */
export const longDay = (value: string, year = false) =>
  new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString(tag(), {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
    ...(year ? { year: 'numeric' as const } : {}),
  });

/** The month of a day, short: « janv. ». */
export const shortMonth = (value: string) =>
  new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString(tag(), {
    month: 'short',
    timeZone: 'UTC',
  });

/** A day as it is said: « Aujourd’hui », « Demain », « 9 janvier », with its hour when it has one. */
export function spokenDay(value: string): string {
  const days = daysUntil(value.slice(0, 10));
  const day =
    days === 0 ? m.today() : days === 1 ? m.day_tomorrow() : longDay(value, Math.abs(days) > 300);
  const said = day.charAt(0).toUpperCase() + day.slice(1);
  const hour = value.split('/')[0]!.slice(11, 16);
  return hour ? `${said}, ${hour}` : said;
}

/** Days from today to a calendar date (negative when past). */
export function daysUntil(value: string, today = new Date()): number {
  const [y, mo, d] = value.slice(0, 10).split('-').map(Number);
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(y!, mo! - 1, d!) - start) / 86_400_000);
}

/** « dans 3 jours », « aujourd’hui », « il y a 2 jours ». */
export function relative(date: string): string {
  const days = daysUntil(date);
  if (days === 0) return m.today();
  return days > 0 ? m.in_days({ count: days }) : m.days_ago({ count: -days });
}

/** A size as people read it: « 1,2 Mo », « 340 ko », « 94 o ». */
export function formatSize(bytes: number): string {
  if (bytes < 1e3) return m.size_bytes({ count: new Intl.NumberFormat(tag()).format(bytes) });
  const [unit, n] =
    bytes >= 1e6 ? (['megabyte', bytes / 1e6] as const) : (['kilobyte', bytes / 1e3] as const);
  return new Intl.NumberFormat(tag(), {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: n < 10 ? 1 : 0,
  }).format(n);
}

/** Where the original is, as the person reads it: « Drive › Trame › Logement ». */
export function whereOf(file: FileItem): string {
  return file.store === 'drive'
    ? `${m.files_drive()} › ${file.path}`
    : `${m.files_local()} › ${file.path}`;
}

/** An app's colour, wherever it is shown. */
export const appColor = (hue: number): string => `oklch(65% .13 ${hue})`;
