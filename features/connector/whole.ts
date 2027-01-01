import { randomUUID } from 'node:crypto';

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const plain = (name: unknown) => String(name).trim().toLowerCase();

/** A template's key as the collection keeps it, when it is said as a word (« mensuel-courses »). */
const keyOf = (key: unknown) =>
  typeof key === 'string'
    ? key
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^[^a-z]+|_+$/g, '')
        .slice(0, 40) || key
    : key;

interface Known {
  apps: { id: string; name: string }[];
  types: { id: string; name: string; aliases: string[] }[];
  views: { id: string; name: string }[];
}

/**
 * A whole app in one Change (spec 054): what the list creates gets its id now, so its parts may name
 * each other whatever their order: a collection or a view by its name, or by the place of the
 * operation that makes it. A link to a collection made further down, and what is computed from it,
 * come in a second step of the same Change.
 */
export function wholeOps(known: Known, said: unknown[]): unknown[] {
  const ids = said.map((op) => {
    if (!isRaw(op) || !['app.create', 'type.create', 'view.create'].includes(String(op.op)))
      return undefined;
    // The person keeps an existing collection: everything that names the new one means it.
    if (isRaw(op.decision) && typeof op.decision.use === 'string') return op.decision.use;
    return typeof op.id === 'string' && UUID.test(op.id) ? op.id : randomUUID();
  });
  const names = (what: 'app' | 'type' | 'view') => {
    const map = new Map<string, string>();
    const held =
      what === 'type'
        ? known.types.flatMap((t) => [t.name, ...t.aliases].map((n) => [n, t.id] as const))
        : (what === 'app' ? known.apps : known.views).map((x) => [x.name, x.id] as const);
    for (const [name, id] of held) map.set(plain(name), id);
    // What this list makes wins over what was there.
    said.forEach((op, i) => {
      const made = isRaw(op) && op.op === `${what}.create` ? op[what] : null;
      if (isRaw(made) && ids[i]) map.set(plain(made.name), ids[i]);
    });
    return map;
  };
  const maps = { app: names('app'), type: names('type'), view: names('view') };
  const find = (what: keyof typeof maps, value: unknown): unknown => {
    if (isRaw(value) && typeof value.op === 'number') return ids[value.op] ?? value;
    if (typeof value === 'number') return ids[value] ?? value;
    if (typeof value !== 'string' || UUID.test(value)) return value;
    const place = /^(?:op:?\s*)?(\d{1,3})$/.exec(value.trim());
    return maps[what].get(plain(value)) ?? (place ? ids[Number(place[1])] : undefined) ?? value;
  };
  const keyed = (value: unknown) =>
    isRaw(value)
      ? Object.fromEntries(Object.entries(value).map(([k, v]) => [String(find('type', k)), v]))
      : value;

  const field = (f: unknown): unknown => {
    if (!isRaw(f)) return f;
    if (f.kind === 'link') {
      const { to, targetOp, ...rest } = f;
      return { ...rest, target: find('type', f.target ?? to ?? targetOp) };
    }
    if (f.kind !== 'rollup' || !isRaw(f.from)) return f;
    // Said beside `from` instead of in it: the same thing is meant.
    const { via, during, ...rest } = f;
    const from: Raw = {
      ...(via === undefined ? {} : { via }),
      ...(during === undefined ? {} : { during }),
      ...f.from,
    };
    return {
      ...rest,
      from: from.type === undefined ? from : { ...from, type: find('type', from.type) },
    };
  };
  const holder = (value: Raw): Raw => ({
    ...value,
    ...(value.appId != null ? { appId: find('app', value.appId) } : {}),
    ...(value.typeId != null ? { typeId: find('type', value.typeId) } : {}),
    ...(Array.isArray(value.fields) ? { fields: value.fields.map(field) } : {}),
    ...(Array.isArray(value.templates)
      ? {
          templates: value.templates.map((t: unknown) =>
            isRaw(t) ? { ...t, key: keyOf(t.key) } : t,
          ),
        }
      : {}),
    ...(value.tables !== undefined ? { tables: keyed(value.tables) } : {}),
    ...(isRaw(value.layout) ? { layout: layout(value.layout) } : {}),
  });
  /** The collection a card of a dashboard reads (spec 088). */
  const of = (key: string, card: Raw): Raw => {
    const part = card[key];
    if (!isRaw(part)) return {};
    // What does not apply is often said empty instead of left out; a field, as its bare key.
    const said = Object.entries(part).flatMap(([k, v]) =>
      v === null || v === '' || (k === 'by' && isRaw(v) && !v.field)
        ? []
        : [[k, k === 'by' && typeof v === 'string' ? { field: v } : v]],
    );
    return { [key]: { ...Object.fromEntries(said), type: find('type', part.type) } };
  };
  const layout = (value: Raw): Raw =>
    Object.fromEntries(
      Object.entries(value).map(([key, part]) => {
        if (key === 'spans') return [key, keyed(part)];
        if (key === 'blocks' && Array.isArray(part))
          return [
            key,
            part.map((b: unknown) =>
              !isRaw(b)
                ? b
                : b.view !== undefined
                  ? { ...b, view: find('view', b.view) }
                  : { ...b, ...of('chart', b), ...of('list', b) },
            ),
          ];
        return [key, isRaw(part) && part.type !== undefined ? of(key, value)[key] : part];
      }),
    );

  /** A rule names collections too: the one it looks at, and those its steps write in. */
  const ruled = (what: unknown): unknown => {
    if (!isRaw(what) || what.kind !== 'rule') return what;
    const step = (s: unknown) => {
      if (!isRaw(s) || !isRaw(s.input) || !Array.isArray(s.input.ops)) return s;
      const ops = s.input.ops.map((o: unknown) =>
        isRaw(o) && o.type !== undefined ? { ...o, type: find('type', o.type) } : o,
      );
      return { ...s, input: { ...s.input, ops } };
    };
    return {
      ...what,
      ...(what.of === undefined ? {} : { of: find('type', what.of) }),
      ...(Array.isArray(what.steps) ? { steps: what.steps.map(step) } : {}),
    };
  };

  const ops = said.map((op, i): unknown => {
    if (!isRaw(op)) return op;
    // What is filed or planned beside the structure names a collection like the rest (spec 069).
    if (String(op.op).startsWith('entry.') && op.type !== undefined)
      return { ...op, type: find('type', op.type) };
    if (op.op === 'routine.create' && isRaw(op.routine)) {
      const part = (value: unknown) =>
        isRaw(value) && value.type !== undefined
          ? {
              ...value,
              type: find('type', value.type),
              ...(value.template === undefined ? {} : { template: keyOf(value.template) }),
            }
          : value;
      return {
        ...op,
        routine: { ...op.routine, when: part(op.routine.when), what: ruled(part(op.routine.what)) },
      };
    }
    const [what, does] = String(op.op).split('.') as ['app' | 'type' | 'view', string];
    if (!(what in maps)) return op;
    if (does !== 'create')
      return {
        ...op,
        [what]: find(what, op[what]),
        ...(isRaw(op.values) ? { values: holder(op.values) } : {}),
      };
    const { appOp, typeOp, ...rest } = op;
    if (!isRaw(op[what])) return op;
    const made = holder(op[what]);
    if (appOp !== undefined) made.appId = ids[Number(appOp)] ?? null;
    if (typeOp !== undefined && what === 'view') made.typeId = ids[Number(typeOp)] ?? null;
    // « In this app, about that collection »: the app's view, kept to it.
    if (what === 'view' && made.appId != null && made.typeId != null) {
      const { typeId, ...app } = made;
      const filter = isRaw(app.filter) ? app.filter : {};
      Object.assign(made, app, { filter: { ...filter, types: [typeId] } });
      delete made.typeId;
    }
    if (what === 'view' && isRaw(made.filter) && Array.isArray(made.filter.types))
      made.filter = { ...made.filter, types: made.filter.types.map((t) => find('type', t)) };
    return {
      ...rest,
      ...(isRaw(op.decision) && op.decision.use ? {} : { id: ids[i] }),
      [what]: made,
    };
  });

  // Apps, then collections, then what they hold of each other, then the views; the rest in its order.
  const is = (kind: string) => ops.filter((op) => isRaw(op) && op.op === kind) as Raw[];
  const types = is('type.create');
  const place = new Map(types.map((op, i) => [String(op.id), i]));
  const later: Raw[] = [];
  // A total over an existing collection may read a link this same list adds there: it comes after.
  const last: Raw[] = [];
  const updated = new Set(is('type.update').map((op) => String(op.type)));
  const waits = (f: Raw) =>
    f.kind === 'rollup' && isRaw(f.from) && updated.has(String(f.from.type));
  const first = types.map((op, i) => {
    const type = op.type as Raw;
    if (!Array.isArray(type.fields) || !op.id) return op;
    const fields = type.fields.filter(isRaw);
    const ahead = (f: Raw) => f.kind === 'link' && (place.get(String(f.target)) ?? -1) > i;
    const reads = (f: Raw) =>
      f.kind === 'rollup' &&
      isRaw(f.from) &&
      f.from.type !== op.id &&
      place.has(String(f.from.type));
    const late = fields.some(waits);
    if (!late && !fields.some((f) => ahead(f) || reads(f))) return op;
    const whole = { op: 'type.update', type: op.id, values: { fields: type.fields } };
    if (late) last.push(whole);
    if (fields.some(ahead) || !late)
      later.push(
        late
          ? {
              ...whole,
              values: { fields: fields.filter((f) => f.kind !== 'rollup' && f.kind !== 'formula') },
            }
          : whole,
      );
    return {
      ...op,
      type: {
        ...type,
        fields: fields.filter((f) => !ahead(f) && f.kind !== 'rollup' && f.kind !== 'formula'),
      },
    };
  });
  const views = is('view.create');
  // A dashboard shows other views: it comes after them.
  const board = (op: Raw) => (op.view as Raw | undefined)?.kind === 'overview';
  const moved = new Set(['app.create', 'type.create', 'view.create']);
  // Nothing is filed or planned before its place is whole.
  const filed = (op: unknown) => isRaw(op) && /^(entry|routine)\./.test(String(op.op));
  return [
    ...is('app.create'),
    ...first,
    ...later,
    ...ops.filter((op) => (!isRaw(op) || !moved.has(String(op.op))) && !filed(op)),
    ...last,
    ...views.filter((op) => !board(op)),
    ...views.filter(board),
    ...ops.filter(filed),
  ];
}

/** The same thing both written and moved: the note becomes it, with all that was said of it. */
function onceEach(ops: unknown[]): unknown[] {
  const same = (a: Raw, b: Raw) =>
    a.type === b.type &&
    isRaw(a.values) &&
    isRaw(b.values) &&
    Boolean(plain(a.values.title)) &&
    plain(a.values.title) === plain(b.values.title);
  const twins = new Map<unknown, Raw>();
  for (const move of ops)
    if (isRaw(move) && move.op === 'entry.move') {
      const twin = ops.find((o) => isRaw(o) && o.op === 'entry.create' && same(o, move));
      if (twin) twins.set(move, twin as Raw);
    }
  const gone = new Set<unknown>(twins.values());
  return ops
    .filter((op) => !gone.has(op))
    .map((op) =>
      twins.has(op)
        ? {
            ...(op as Raw),
            values: { ...(twins.get(op)!.values as Raw), ...((op as Raw).values as Raw) },
          }
        : op,
    );
}

/**
 * New entries of one list that name each other (spec 069): a link says the other's title, the list
 * writes the one pointed to first. What names nothing of the list is left as said.
 */
export function linkedOps(
  known: { id: string; fields: { key: string; kind: string; target?: string }[] }[],
  said: unknown[],
): unknown[] {
  const ops = onceEach(said);
  const fields = new Map<string, Raw[]>(known.map((t) => [t.id, t.fields as unknown as Raw[]]));
  for (const op of ops) {
    if (!isRaw(op)) continue;
    const of = op.op === 'type.create' ? op.type : op.op === 'type.update' ? op.values : null;
    const id = op.op === 'type.create' ? op.id : op.type;
    if (isRaw(of) && Array.isArray(of.fields)) fields.set(String(id), of.fields.filter(isRaw));
  }
  const fresh = (op: unknown): op is Raw =>
    isRaw(op) && op.op === 'entry.create' && op.match === undefined && isRaw(op.values);
  const made = ops.filter(fresh).map((op) => ({ op, id: op.id ? String(op.id) : randomUUID() }));
  if (made.length < 2 && !ops.some((o) => isRaw(o) && o.op === 'entry.move')) return ops;
  const named = new Map<string, string>();
  for (const { op, id } of made)
    named.set(`${String(op.type)} ${plain((op.values as Raw).title)}`, id);
  // A note moved in the list is one of those the others can name.
  for (const op of ops)
    if (isRaw(op) && op.op === 'entry.move' && isRaw(op.values) && typeof op.entry === 'string')
      named.set(`${String(op.type)} ${plain(op.values.title)}`, op.entry);
  const moved = new Set(
    ops.flatMap((op) => (isRaw(op) && op.op === 'entry.move' ? [String(op.entry)] : [])),
  );
  const ids = new Map(made.map((m) => [m.op, m.id]));
  const needs = new Map<unknown, Set<string>>();
  const put = ops.map((op) => {
    if (!isRaw(op) || !isRaw(op.values) || !String(op.op).startsWith('entry.')) return op;
    const wants = new Set<string>();
    const point = (target: unknown, value: unknown): unknown => {
      if (Array.isArray(value)) return value.map((v) => point(target, v));
      const id =
        typeof value === 'string' && !UUID.test(value)
          ? named.get(`${String(target)} ${plain(value)}`)
          : typeof value === 'string' && (made.some((m) => m.id === value) || moved.has(value))
            ? value
            : undefined;
      if (id) wants.add(id);
      return id ?? value;
    };
    const links = (fields.get(String(op.type)) ?? []).filter((f) => f.kind === 'link');
    const values = { ...op.values };
    for (const f of links)
      if (values[String(f.key)] !== undefined)
        values[String(f.key)] = point(f.target, values[String(f.key)]);
    const id = ids.get(op);
    const next = { ...op, ...(id ? { id } : {}), values };
    needs.set(next, wants);
    return next;
  });
  // Those pointed to come first; a circle is left in its order, and refused where it breaks.
  const out: unknown[] = [];
  const done = new Set<string>();
  let rest = put;
  while (rest.length) {
    const ready = rest.filter((op) => [...(needs.get(op) ?? [])].every((id) => done.has(id)));
    if (!ready.length) return [...out, ...rest];
    for (const op of ready) {
      if (isRaw(op) && op.op === 'entry.create' && op.id) done.add(String(op.id));
      if (isRaw(op) && op.op === 'entry.move') done.add(String(op.entry));
    }
    out.push(...ready);
    rest = rest.filter((op) => !ready.includes(op));
  }
  return out;
}
