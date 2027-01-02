/** The connector's pure part: what the assistant is told, the tools it sees, how values read. */
import { type Finding, waysOf, clocksOf } from '@trame/contracts';

/** A field as the connector reads it (structural, so the domain imports nothing). */
interface FieldLike {
  kind: string;
  currency?: string | undefined;
  unit?: string | undefined;
}

/** Settings left at their default say nothing: the map leaves them out. */
const QUIET = new Set(['long', 'unique', 'time', 'end', 'multiple', 'deadline']);

/**
 * A field's whole definition for the assistant (spec 030), as JSON it can send back in
 * `type.update`: options and colours, link target, formula, rollup source, display settings. Names
 * of the collections it points to ride along (`targetName`, `fromTypeName`); Trame ignores them
 * when they come back.
 */
export function fieldDefinition(
  field: Record<string, unknown> & { key: string; label: string; kind: string },
  typeName: (id: string) => string | undefined,
): string {
  // Key, label and kind first, then the rest in a fixed order, whatever the database keeps.
  const def: Record<string, unknown> = { key: field.key, label: field.label, kind: field.kind };
  for (const [k, v] of Object.entries(field).sort(([a], [b]) => a.localeCompare(b))) {
    if (k in def) continue;
    if (v === undefined || (v === false && QUIET.has(k))) continue;
    def[k] = v;
  }
  if (field.key === 'title' && def.required === undefined) def.required = true;
  if (field.kind === 'link' && typeof field.target === 'string')
    def.targetName = typeName(field.target) ?? 'unknown';
  const from = field.from as { type?: string } | undefined;
  if (field.kind === 'rollup' && from?.type) def.fromTypeName = typeName(from.type) ?? 'unknown';
  if (field.kind === 'rollup' || field.kind === 'formula') def.computed = true;
  return JSON.stringify(def);
}

/** One point of the space's map (spec 031) as a line for the assistant, collection names given. */
export function findingLine(
  f: Finding,
  name: (id: string) => string,
  field: (type: string, key: string) => string,
): string {
  const names = (ids: string[]) => ids.map(name).join(', ');
  switch (f.code) {
    case 'loose':
      return `${f.count} of ${name(f.types[0])} say no ${f.links.map((l) => field(f.types[0], l)).join(' nor ')}: the totals that count on it leave them out. Ask the person which one, then entry.update them.`;
    case 'mixed':
      return `${field(f.types[0], f.field)} of ${name(f.types[0])} has no result for some entries: amounts of several currencies and no rate. Ask the person for the rate, then give it in rates (type.update).`;
    case 'belongs':
      return `${name(f.types[0])} is on its own, but its links all reach the app ${f.app}: it may belong there (type.update appId).`;
    case 'rollup':
      return `${name(f.types[1])} points to ${name(f.types[0])} (field ${f.link}) with amounts or numbers (${field(f.types[1], f.of)}), and nothing adds them up there: a rollup could.`;
    case 'deadline':
      return `No routine watches the deadline ${field(f.types[0], f.field)} of ${name(f.types[0])}.`;
    case 'hub':
      return `${names(f.types)}: the crossroads, three collections or more point there.`;
    case 'empty':
      return `No entry yet in ${names(f.types)}.`;
    case 'idle':
      return 'No routine is on and no skill exists: nothing happens unless someone acts.';
  }
}

/** One value as plain text for the assistant. */
export function valueLine(
  field: FieldLike,
  value: unknown,
  people: { id: string; name: string }[] = [],
): string {
  if (value == null) return '';
  if (field.kind === 'person')
    return (Array.isArray(value) ? value : [value])
      .map((id) => people.find((p) => p.id === id)?.name ?? 'a former member')
      .join(', ');
  // An amount, stored or computed (spec 029).
  if (typeof value === 'object' && !Array.isArray(value) && 'amount' in value)
    return `${String((value as { amount: unknown }).amount)} ${String(
      (value as { currency?: unknown }).currency ?? field.currency ?? '',
    )}`.trim();
  if (field.kind === 'number' && field.unit) return `${String(value)} ${field.unit}`;
  if (field.kind === 'checkbox') return value === true ? 'yes' : 'no';
  if (field.kind === 'file' && Array.isArray(value))
    return value.map((v) => `file ${String((v as { file?: unknown }).file)}`).join(', ');
  if (Array.isArray(value)) return value.map(String).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const CHANNEL: Record<string, string> = {
  email: 'by e-mail',
  chat: 'by chat',
  device: 'on their devices',
  messenger: 'by messenger',
  space: 'in the space',
};
/** « on their devices and by e-mail » */
export const waysSaid = (where: string | string[]) =>
  waysOf(where)
    .map((way) => CHANNEL[way] ?? way)
    .join(' and ');

/** A routine as one line for the assistant (structural, so the domain imports nothing). */
export function routineLine(
  r: {
    id: string;
    when: {
      kind: string;
      moments?: ({ at: string } | { before: number; unit: string; time?: string | undefined })[];
      entry?: string | undefined;
      again?: { every: number; unit: string } | undefined;
      hour?: number;
      minute?: number | undefined;
      more?: { hour: number; minute?: number | undefined }[] | undefined;
      day?: number;
      days?: number[];
      type?: string | undefined;
      field?: string | undefined;
      months?: number[] | undefined;
      on?: string;
      only?: string | undefined;
      routine?: string | undefined;
    };
    tried?: unknown;
    what: {
      if?: { where?: unknown; judged?: string | undefined };
      steps?: unknown[];
      level?: string;
      kind: string;
      text?: string | undefined;
      skill?: string | undefined;
      type?: string | undefined;
      template?: string;
      tools?: string[] | undefined;
      name?: string;
      action?: string;
    };
    where: string | string[];
    timeZone: string;
    paused: boolean;
    nextRunAt: string | null;
    lastState: string | null;
    lastDetail: string | null;
  },
  typeName: (id: string) => string | undefined,
): string {
  const at = clocksOf({ ...r.when, hour: r.when.hour ?? 0 }).join(' and ');
  const when =
    r.when.kind === 'event'
      ? r.when.on === 'entry'
        ? `when an entry of ${typeName(r.when.type ?? '') ?? 'a type'} is ${r.when.only ?? 'added or changed'}`
        : r.when.on === 'mail'
          ? 'when a mail is received'
          : r.when.on === 'press'
            ? `a button on each entry of ${typeName(r.when.type ?? '') ?? 'a type'}`
            : `at the end of the routine ${r.when.routine}`
      : r.when.kind === 'moments'
        ? `${(r.when.moments ?? [])
            .map((m) =>
              'at' in m
                ? `at ${m.at}`
                : `${m.before} ${m.unit}(s) before${m.time ? ` at ${m.time}` : ''}`,
            )
            .join(
              ' and ',
            )}${r.when.field ? ` (${r.when.field} of ${r.when.entry ? `entry ${r.when.entry}` : (typeName(r.when.type ?? '') ?? 'a type')})` : ''}${r.when.again ? `, then every ${r.when.again.every} ${r.when.again.unit}(s) until done` : ''}`
        : r.when.kind === 'daily'
          ? `every day at ${at}`
          : r.when.kind === 'weekly'
            ? `every ${DAYS[r.when.day ?? 0]} at ${at}`
            : r.when.kind === 'monthly'
              ? `on day ${r.when.day} of ${r.when.months ? `months ${r.when.months.join(', ')}` : 'every month'} at ${at}`
              : `each day at ${at}, ${typeName(r.when.type ?? '') ?? 'a type'}.${r.when.field} ${(
                  r.when.days ?? []
                ).join(' and ')} days ahead`;
  const what =
    r.what.kind === 'skill'
      ? `follow the skill ${r.what.skill}${r.what.text ? ` “${r.what.text}”` : ''}`
      : r.what.kind === 'tidy'
        ? 'file the quick notes that wait'
        : r.what.kind === 'copy'
          ? 'copy the space in their Drive'
          : r.what.kind === 'morning'
            ? 'send the day in one message'
            : r.what.kind === 'bring'
              ? `have ${r.what.action} bring rows into ${typeName(r.what.type ?? '') ?? 'the quick notes'} “${r.what.name ?? ''}”`
              : r.what.kind === 'rule'
                ? `“${r.what.name ?? ''}”${r.what.if?.where || r.what.if?.judged ? ` if ${JSON.stringify(r.what.if)}` : ''}, ${r.what.steps?.length} step(s), level ${r.what.level}${r.tried ? '' : ', not tried yet'}`
                : r.what.kind === 'act'
                  ? `do ${r.what.action} “${r.what.name ?? ''}”`
                  : r.what.kind === 'ideas'
                    ? `look for ideas${r.what.tools ? ` in ${r.what.tools.length} connected tool(s)` : ''}${r.what.text ? ` “${r.what.text}”` : ''}`
                    : r.what.kind === 'ask'
                      ? `ask Trame “${r.what.text ?? ''}”`
                      : r.what.kind === 'create'
                        ? `write an entry in ${typeName(r.what.type ?? '') ?? 'a type'} from the template ${r.what.template}`
                        : `remind “${r.what.text ?? ''}”`;
  const state = r.paused
    ? 'paused'
    : `next ${r.nextRunAt ? new Date(r.nextRunAt).toISOString().slice(0, 16).replace('T', ' ') : '—'} UTC`;
  const last = r.lastState
    ? `; last: ${r.lastState}${r.lastDetail ? ` (${r.lastDetail})` : ''}`
    : '';
  return `- ${when} (${r.timeZone}): ${what}, ${waysSaid(r.where)}; ${state}${last}. id ${r.id}`;
}
