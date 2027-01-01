import { pruneSettings, typesOfApp, type Condition, type Where } from '@trame/contracts';
import type { Routine } from '@trame/routines';
import type { App, Field, Structure, Type, View } from '@trame/structure';

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;

/** Words that name someone or something of the person: an address, a link, a long number, an id. */
export const personal = (text: string) =>
  /\S@\S|https?:|www\.|\d(?:[\s().-]?\d){6,}/i.test(text) || UUID.test(text);
const anyPersonal = (value: unknown): boolean =>
  typeof value === 'string'
    ? personal(value)
    : Array.isArray(value)
      ? value.some(anyPersonal)
      : isRaw(value)
        ? Object.values(value).some(anyPersonal)
        : false;

export type Part = 'field' | 'view' | 'routine';
export interface Model {
  name: string;
  description: string;
  ops: (Raw & { op: string })[];
  /** What stays with the person who gives it, told before the link is made. */
  left: { kind: Part; name: string }[];
}

const without = <T extends object, K extends string>(from: T, key: K): Omit<T, K> =>
  Object.fromEntries(Object.entries(from).filter(([k]) => k !== key)) as Omit<T, K>;

/** The n-th word of a model: `a`, `b`, … `aa`: what its operations name each other by. */
function wordAt(n: number): string {
  const last = String.fromCharCode(97 + (n % 26));
  return n < 26 ? last : wordAt(Math.floor(n / 26) - 1) + last;
}

/**
 * The same value with each id by its word. What names anything else is taken out: an item of a list, a
 * key of a record, or the whole when nothing around can do without it.
 */
function named(value: unknown, words: Map<string, string>): unknown {
  if (typeof value === 'string') {
    if (!UUID.test(value)) return value;
    return words.get(value) ? `$${words.get(value)}` : undefined;
  }
  if (Array.isArray(value)) return value.map((v) => named(v, words)).filter((v) => v !== undefined);
  if (!isRaw(value)) return value;
  const out: Raw = {};
  for (const [key, held] of Object.entries(value)) {
    const byId = UUID.test(key);
    if (byId && !words.has(key)) continue;
    const kept = named(held, words);
    if (kept === undefined && held !== undefined) {
      if (byId) continue;
      return undefined;
    }
    out[byId ? `$${words.get(key)}` : key] = kept;
  }
  return out;
}

/** A condition that says how things are sorted out, not what the person has: an option, a span, a number. */
function general(c: Condition, fields: Field[]): boolean {
  if (c.value === undefined || c.op === 'during' || typeof c.value === 'number') return true;
  const field = fields.find((f) => f.key === c.field);
  if (field?.kind === 'choice')
    return [c.value].flat().every((v) => field.options.includes(String(v)));
  const said = [c.value].flat().map(String);
  return said.every((v) => v === 'me' || /^\{today(?:[+-]\d+)?\}$/.test(v));
}
const generalWhere = (where: Where, fields: Field[]): Where => ({
  ...where,
  rules: where.rules.flatMap((rule): Where['rules'] => {
    if (!('rules' in rule)) return general(rule, fields) ? [rule] : [];
    const rules = rule.rules.filter((c) => general(c, fields));
    return rules.length ? [{ ...rule, rules }] : [];
  }),
});

/** A collection's details without what they point to outside the topic, nor what is computed from it. */
function fieldsIn(type: Type, inside: Set<string>): Field[] {
  let kept = type.fields.map((f): Field => {
    if (f.kind === 'text' || f.kind === 'money' || f.kind === 'number') {
      return without(f, 'default') as Field;
    }
    return f.kind === 'rollup' && f.where && anyPersonal(f.where) ? { ...f, where: undefined } : f;
  });
  for (;;) {
    const keys = new Set(kept.map((f) => f.key));
    const gone = type.fields.filter((f) => !keys.has(f.key)).map((f) => f.key);
    const next = kept.filter((f) => {
      if (f.kind === 'link') return inside.has(f.target);
      if (f.kind === 'rollup') {
        const { from } = f;
        if (from.type ? !inside.has(from.type) : !keys.has(from.link)) return false;
        return ![from.via, from.during?.by].some((k) => k && gone.includes(k));
      }
      if (f.kind === 'formula') return !gone.some((k) => new RegExp(`\\b${k}\\b`).test(f.expr));
      return true;
    });
    if (next.length === kept.length) return kept.map((f) => withoutToward(f, keys));
    kept = next;
  }
}
function withoutToward(f: Field, keys: Set<string>): Field {
  if (!('toward' in f) || !f.toward || keys.has(f.toward.field)) return f;
  return without(f, 'toward') as Field;
}

/** A routine or a button that says how the topic works; null when it holds something of the person. */
function routineIn(r: Routine, types: Map<string, Field[]>): Raw | null {
  const { when, what } = r;
  const about =
    when.kind === 'deadline'
      ? when.type
      : when.kind === 'moments'
        ? when.type
        : when.kind === 'event'
          ? when.type
          : what.kind === 'rule'
            ? what.of
            : undefined;
  const fields = about && types.get(about);
  if (!fields) return null;
  if (when.kind === 'moments' && (when.entry || when.moments.some((m) => 'at' in m))) return null;
  if (what.kind !== 'remind' && what.kind !== 'rule') return null;
  if (anyPersonal(what.kind === 'remind' ? what.text : [what.name, what.if.judged ?? '']))
    return null;
  if (what.kind === 'rule') {
    // A step of a service is done with an account: it stays with the person.
    if (what.steps.some((s) => s.use === 'tool')) return null;
    const { where } = what.if;
    if (where && JSON.stringify(generalWhere(where, fields)) !== JSON.stringify(where)) return null;
  }
  return {
    when,
    what: what.kind === 'rule' ? { ...what, level: what.level === 'alone' ? 'ask' : what.level } : what, // prettier-ignore
    where: what.kind === 'rule' ? undefined : 'email',
    paused: true,
  };
}
/** Steps may name a collection of the topic by its id; anything else of the person's has no place there. */
const stepsClear = (routine: Raw) => {
  const { what } = routine as { what: { kind: string; steps?: unknown } };
  return what.kind !== 'rule' || !anyPersonal(what.steps);
};

const routineName = (r: Routine) =>
  'name' in r.what ? r.what.name : 'text' in r.what ? (r.what.text ?? '') : '';
const routineAbout = (r: Routine, ids: Set<string>) => {
  const said = [
    'type' in r.when ? r.when.type : undefined,
    r.what.kind === 'rule' ? r.what.of : undefined,
    'type' in r.what ? r.what.type : undefined,
  ];
  return said.some((id) => id && ids.has(id));
};

/**
 * A topic as a model (spec 111): its collections, details, views, buttons and routines, these last turned
 * off. Never an entry, a template's values, a person, an account, a service, an address.
 */
export function modelOf(structure: Structure, app: App, routines: Routine[]): Model {
  const types = typesOfApp(app.id, structure.types, structure.views);
  const views = structure.views.filter((v) => v.appId === app.id || types.some((t) => t.id === v.typeId)); // prettier-ignore
  const inside = new Set(types.map((t) => t.id));
  const words = new Map(
    [app.id, ...types.map((t) => t.id), ...views.map((v) => v.id)].map((id, i) => [id, wordAt(i)]),
  );
  const left: Model['left'] = [];
  const clear = (text: string) => (anyPersonal(text) ? '' : text);
  const fields = new Map(types.map((t) => [t.id, fieldsIn(t, inside)]));
  const gone = new Set<string>();
  for (const t of types)
    for (const f of t.fields)
      if (!fields.get(t.id)!.some((k) => k.key === f.key)) {
        gone.add(f.key);
        left.push({ kind: 'field', name: f.label });
      }

  const ops: Model['ops'] = [];
  const add = (op: string, rest: Raw) => {
    const kept = named(rest, words);
    if (!isRaw(kept)) return false;
    ops.push({ op, ...kept });
    return true;
  };
  add('app.create', { id: app.id, app: { name: app.name, description: clear(app.description), hue: app.hue, icon: app.icon } }); // prettier-ignore
  // Collections first, then what they hold of each other: nothing names what is not there yet.
  const plain = (f: Field) => f.kind !== 'link' && f.kind !== 'rollup' && f.kind !== 'formula';
  for (const t of types)
    add('type.create', {
      id: t.id,
      type: {
        appId: app.id,
        name: t.name,
        aliases: t.aliases,
        description: clear(t.description),
        fields: fields.get(t.id)!.filter(plain),
      },
    });
  const reads = (t: Type) =>
    fields.get(t.id)!.flatMap((f) => (f.kind === 'rollup' ? [f.from.type ?? targetOf(t, f.from.link)] : [])); // prettier-ignore
  const targetOf = (t: Type, link: string) => {
    const f = t.fields.find((x) => x.key === link);
    return f?.kind === 'link' ? f.target : t.id;
  };
  for (const t of types)
    if (fields.get(t.id)!.some((f) => f.kind === 'link'))
      add('type.update', {
        type: t.id,
        values: { fields: fields.get(t.id)!.filter((f) => plain(f) || f.kind === 'link') },
      });
  const waiting = types.filter((t) => fields.get(t.id)!.some((f) => f.kind === 'rollup' || f.kind === 'formula')); // prettier-ignore
  while (waiting.length) {
    // What another one reads is whole before it; two that read each other go in the order they have.
    const free = waiting.findIndex((t) => !reads(t).some((id) => id !== t.id && waiting.some((w) => w.id === id))); // prettier-ignore
    const [t] = waiting.splice(Math.max(0, free), 1);
    add('type.update', { type: t!.id, values: { fields: fields.get(t!.id)! } });
  }

  const asModel = (v: View): Raw | null => {
    const layout = JSON.stringify(v.layout);
    if ([...gone].some((key) => layout.includes(`"${key}"`))) return null;
    const tables = Object.fromEntries(
      Object.entries(v.tables)
        .filter(([id]) => inside.has(id))
        .map(([id, t]) => {
          const mine = fields.get(id)!;
          const where = t.where && generalWhere(t.where, mine);
          const rest = without(t, 'where');
          const linked = { fields: (of: string) => fields.get(of) };
          return [id, pruneSettings(mine, where?.rules.length ? { ...rest, where } : rest, linked)];
        }),
    );
    return { appId: v.appId && app.id, typeId: v.typeId, name: v.name, kind: v.kind, filter: v.filter, tables, mode: v.mode, layout: v.layout }; // prettier-ignore
  };
  // A dashboard shows other views: it comes after them, without those that stay.
  for (const v of [...views].sort(
    (a, b) => Number(a.kind === 'overview') - Number(b.kind === 'overview'),
  )) {
    // prettier-ignore
    const view = asModel(v);
    if (view && add('view.create', { id: v.id, view })) continue;
    words.delete(v.id);
    left.push({ kind: 'view', name: v.name });
  }
  for (const r of routines.filter((x) => routineAbout(x, inside))) {
    const routine = routineIn(r, fields);
    const kept = routine && named({ routine: JSON.parse(JSON.stringify(routine)) as Raw }, words);
    if (isRaw(kept) && stepsClear(kept.routine as Raw)) ops.push({ op: 'routine.create', ...kept });
    else left.push({ kind: 'routine', name: routineName(r) });
  }
  return { name: app.name, description: clear(app.description), ops, left };
}
