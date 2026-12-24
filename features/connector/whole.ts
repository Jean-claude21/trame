import { randomUUID } from 'node:crypto';

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const plain = (name: unknown) => String(name).trim().toLowerCase();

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
    return f.kind === 'rollup' && isRaw(f.from) && f.from.type !== undefined
      ? { ...f, from: { ...f.from, type: find('type', f.from.type) } }
      : f;
  };
  const holder = (value: Raw): Raw => ({
    ...value,
    ...(value.appId != null ? { appId: find('app', value.appId) } : {}),
    ...(value.typeId != null ? { typeId: find('type', value.typeId) } : {}),
    ...(Array.isArray(value.fields) ? { fields: value.fields.map(field) } : {}),
    ...(value.tables !== undefined ? { tables: keyed(value.tables) } : {}),
    ...(isRaw(value.layout) ? { layout: layout(value.layout) } : {}),
  });
  const layout = (value: Raw): Raw =>
    Object.fromEntries(
      Object.entries(value).map(([key, part]) => {
        if (key === 'spans') return [key, keyed(part)];
        if (key === 'blocks' && Array.isArray(part))
          return [
            key,
            part.map((b: unknown) =>
              isRaw(b) && b.view !== undefined ? { ...b, view: find('view', b.view) } : b,
            ),
          ];
        return [
          key,
          isRaw(part) && part.type !== undefined
            ? { ...part, type: find('type', part.type) }
            : part,
        ];
      }),
    );

  const ops = said.map((op, i): unknown => {
    if (!isRaw(op)) return op;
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
    if (!fields.some((f) => ahead(f) || reads(f))) return op;
    later.push({ op: 'type.update', type: op.id, values: { fields: type.fields } });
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
  return [
    ...is('app.create'),
    ...first,
    ...later,
    ...ops.filter((op) => !isRaw(op) || !moved.has(String(op.op))),
    ...views.filter((op) => !board(op)),
    ...views.filter(board),
  ];
}
