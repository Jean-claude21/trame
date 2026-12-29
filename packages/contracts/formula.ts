/**
 * Computed fields (spec 029), pure: the formula language, the rollup operations, and the values an
 * entry shows. Nothing computed is stored: Trame computes it on each read, the same way for the
 * console, the assistants and the programs. Money is counted in cents, never in floating sums.
 */

/** A computed value while it is worked on. */
export type Cv =
  | { t: 'num'; v: number }
  | { t: 'money'; cents: number; cur: string }
  /** `YYYY-MM-DD`, or `YYYY-MM-DDTHH:MM` when it carries an hour. */
  | { t: 'date'; v: string }
  | { t: 'bool'; v: boolean }
  | { t: 'text'; v: string };

/** A value as stored, the form the rest of Trame reads. */
export type StoredValue = string | number | boolean | { amount: string; currency: string };

/** What the engine needs to know of a field. */
export interface FieldLike {
  key: string;
  kind: string;
  currency?: string | undefined;
  expr?: string | undefined;
}

type Node =
  | { n: 'lit'; v: Cv }
  | { n: 'ref'; key: string; at: number }
  | { n: 'call'; fn: string; args: Node[]; at: number }
  | { n: 'neg'; a: Node }
  | { n: 'not'; a: Node }
  | { n: 'bin'; op: string; a: Node; b: Node };

export type FormulaProblem =
  | { code: 'formula_syntax'; at: number }
  | { code: 'formula_unknown_field'; name: string }
  | { code: 'formula_unknown_function'; name: string }
  | { code: 'formula_arity'; name: string }
  | { code: 'formula_cycle'; name: string };

/** Words of the language, in English and in French. */
const WORDS: Record<string, string> = {
  and: 'and',
  et: 'and',
  or: 'or',
  ou: 'or',
  not: 'not',
  non: 'not',
  true: 'true',
  vrai: 'true',
  false: 'false',
  faux: 'false',
};

/** Functions: how many arguments each takes. */
const FUNCTIONS: Record<string, [number, number]> = {
  today: [0, 0],
  days: [1, 2],
  round: [1, 2],
  min: [1, 20],
  max: [1, 20],
  abs: [1, 1],
  if: [3, 3],
  empty: [1, 1],
};

type Tok = { k: 'num' | 'str' | 'id' | 'op' | 'end'; v: string; at: number };

const OPS = ['<=', '>=', '!=', '<>', '=', '<', '>', '+', '-', '*', '/', '×', '÷', '(', ')', ','];

function tokenize(src: string): Tok[] | { at: number } {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const num = /^\d+(?:\.\d+)?/.exec(src.slice(i));
    if (num) {
      out.push({ k: 'num', v: num[0], at: i });
      i += num[0].length;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const end = src.indexOf(ch, i + 1);
      if (end < 0) return { at: i };
      out.push({ k: 'str', v: src.slice(i + 1, end), at: i });
      i = end + 1;
      continue;
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (id) {
      out.push({ k: 'id', v: id[0], at: i });
      i += id[0].length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) return { at: i };
    out.push({ k: 'op', v: op === '×' ? '*' : op === '÷' ? '/' : op === '<>' ? '!=' : op, at: i });
    i += op.length;
  }
  out.push({ k: 'end', v: '', at: src.length });
  return out;
}

/** Parses a formula; the node tree or where it stops making sense. */
export function parseFormula(src: string): { node: Node } | { problem: FormulaProblem } {
  const toks = tokenize(src);
  if (!Array.isArray(toks)) return { problem: { code: 'formula_syntax', at: toks.at } };
  let p = 0;
  const peek = () => toks[p]!;
  const word = (t: Tok) => (t.k === 'id' ? WORDS[t.v.toLowerCase()] : undefined);
  const isOp = (v: string) => peek().k === 'op' && peek().v === v;
  const fail = (): never => {
    throw new SyntaxAt(peek().at);
  };

  const primary = (): Node => {
    const t = peek();
    if (t.k === 'num') {
      p++;
      return { n: 'lit', v: { t: 'num', v: Number(t.v) } };
    }
    if (t.k === 'str') {
      p++;
      return { n: 'lit', v: { t: 'text', v: t.v } };
    }
    if (isOp('(')) {
      p++;
      const inner = or();
      if (!isOp(')')) fail();
      p++;
      return inner;
    }
    if (t.k === 'id') {
      const w = word(t);
      if (w === 'true' || w === 'false') {
        p++;
        return { n: 'lit', v: { t: 'bool', v: w === 'true' } };
      }
      if (w) fail();
      p++;
      if (isOp('(')) {
        p++;
        const args: Node[] = [];
        if (!isOp(')')) {
          args.push(or());
          while (isOp(',')) {
            p++;
            args.push(or());
          }
        }
        if (!isOp(')')) fail();
        p++;
        return { n: 'call', fn: t.v.toLowerCase(), args, at: t.at };
      }
      return { n: 'ref', key: t.v, at: t.at };
    }
    return fail();
  };
  const unary = (): Node => {
    if (isOp('-')) {
      p++;
      return { n: 'neg', a: unary() };
    }
    return primary();
  };
  const product = (): Node => {
    let a = unary();
    while (isOp('*') || isOp('/')) {
      const op = peek().v;
      p++;
      a = { n: 'bin', op, a, b: unary() };
    }
    return a;
  };
  const sum = (): Node => {
    let a = product();
    while (isOp('+') || isOp('-')) {
      const op = peek().v;
      p++;
      a = { n: 'bin', op, a, b: product() };
    }
    return a;
  };
  const compare = (): Node => {
    const a = sum();
    if (['=', '!=', '<', '<=', '>', '>='].some(isOp)) {
      const op = peek().v;
      p++;
      return { n: 'bin', op, a, b: sum() };
    }
    return a;
  };
  const not = (): Node => {
    if (word(peek()) === 'not') {
      p++;
      return { n: 'not', a: not() };
    }
    return compare();
  };
  const and = (): Node => {
    let a = not();
    while (word(peek()) === 'and') {
      p++;
      a = { n: 'bin', op: 'and', a, b: not() };
    }
    return a;
  };
  const or = (): Node => {
    let a = and();
    while (word(peek()) === 'or') {
      p++;
      a = { n: 'bin', op: 'or', a, b: and() };
    }
    return a;
  };

  try {
    if (peek().k === 'end') fail();
    const node = or();
    if (peek().k !== 'end') fail();
    const bad = checkCalls(node);
    return bad ? { problem: bad } : { node };
  } catch (error) {
    if (error instanceof SyntaxAt) return { problem: { code: 'formula_syntax', at: error.at } };
    throw error;
  }
}

class SyntaxAt extends Error {
  constructor(readonly at: number) {
    super('formula syntax');
  }
}

function checkCalls(node: Node): FormulaProblem | null {
  switch (node.n) {
    case 'call': {
      const arity = FUNCTIONS[node.fn];
      if (!arity) return { code: 'formula_unknown_function', name: node.fn };
      if (node.args.length < arity[0] || node.args.length > arity[1])
        return { code: 'formula_arity', name: node.fn };
      for (const a of node.args) {
        const bad = checkCalls(a);
        if (bad) return bad;
      }
      return null;
    }
    case 'neg':
    case 'not':
      return checkCalls(node.a);
    case 'bin':
      return checkCalls(node.a) ?? checkCalls(node.b);
    default:
      return null;
  }
}

/** The field keys a formula reads. */
export function formulaRefs(node: Node): string[] {
  switch (node.n) {
    case 'ref':
      return [node.key];
    case 'call':
      return node.args.flatMap(formulaRefs);
    case 'neg':
    case 'not':
      return formulaRefs(node.a);
    case 'bin':
      return [...formulaRefs(node.a), ...formulaRefs(node.b)];
    default:
      return [];
  }
}

/** Kinds a formula can read; files and links have no value to compute with. */
const READABLE = ['text', 'date', 'money', 'number', 'choice', 'checkbox', 'rollup', 'formula'];

/**
 * What is wrong with the formulas of a set of fields: a sentence that does not parse, a key that
 * is not a readable field, or formulas that read each other in a loop. Null when all hold.
 */
export function formulasProblem(fields: FieldLike[]): (FormulaProblem & { key: string }) | null {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const refs = new Map<string, string[]>();
  for (const field of fields) {
    if (field.kind !== 'formula') continue;
    const parsed = parseFormula(field.expr ?? '');
    if ('problem' in parsed) return { ...parsed.problem, key: field.key };
    const read = formulaRefs(parsed.node);
    for (const name of read) {
      const target = byKey.get(name);
      if (!target || !READABLE.includes(target.kind) || name === field.key)
        return { code: 'formula_unknown_field', name, key: field.key };
    }
    refs.set(field.key, read);
  }
  // A loop: a formula that reads, through others, itself.
  const state = new Map<string, 'open' | 'done'>();
  const visit = (key: string): string | null => {
    if (state.get(key) === 'done') return null;
    if (state.get(key) === 'open') return key;
    state.set(key, 'open');
    for (const next of refs.get(key) ?? []) {
      const loop = refs.has(next) ? visit(next) : null;
      if (loop) return loop;
    }
    state.set(key, 'done');
    return null;
  };
  for (const key of refs.keys()) {
    const loop = visit(key);
    if (loop) return { code: 'formula_cycle', name: loop, key };
  }
  return null;
}

// ---- Values ----------------------------------------------------------------------------------

function centsOf(amount: string): number | undefined {
  const m = /^(-?)(\d{1,12})(?:\.(\d{1,2}))?$/.exec(amount);
  if (!m) return undefined;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'));
  return m[1] ? -cents : cents;
}

function amountOf(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** A stored value as the engine reads it; an unticked box reads « no ». */
export function cvOf(field: FieldLike, value: unknown): Cv | undefined {
  switch (field.kind) {
    case 'number':
      return typeof value === 'number' ? { t: 'num', v: value } : undefined;
    case 'money': {
      if (typeof value !== 'object' || value === null || !('amount' in value)) return undefined;
      const { amount, currency } = value as { amount: string; currency: string };
      const cents = centsOf(String(amount));
      return cents === undefined ? undefined : { t: 'money', cents, cur: currency };
    }
    case 'date':
      return typeof value === 'string' ? { t: 'date', v: value.split('/')[0]! } : undefined;
    case 'checkbox':
      return { t: 'bool', v: value === true };
    case 'text':
      return typeof value === 'string' ? { t: 'text', v: value } : undefined;
    case 'choice':
      return typeof value === 'string'
        ? { t: 'text', v: value }
        : Array.isArray(value)
          ? { t: 'text', v: value.join(', ') }
          : undefined;
    default:
      return undefined;
  }
}

/** A computed value in the stored form. */
export function storedOf(cv: Cv): StoredValue {
  switch (cv.t) {
    case 'money':
      return { amount: amountOf(cv.cents), currency: cv.cur };
    case 'num':
      return Math.round(cv.v * 1e9) / 1e9;
    case 'bool':
      return cv.v;
    default:
      return cv.v;
  }
}

const DAY = 86_400_000;
const dayOf = (date: string) =>
  Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
function addDays(date: string, n: number): string {
  const d = new Date(dayOf(date) + Math.round(n) * DAY).toISOString().slice(0, 10);
  return d + date.slice(10);
}
const days = (from: string, to: string) => Math.round((dayOf(to) - dayOf(from)) / DAY);

function arith(op: string, a: Cv, b: Cv): Cv | undefined {
  // Nothing of one currency beside something of another is just that something (spec 070).
  if ((op === '+' || op === '-') && a.t === 'money' && b.t === 'money' && a.cur !== b.cur) {
    if (!b.cents) return a;
    if (!a.cents) return op === '+' ? b : { ...b, cents: -b.cents };
  }
  if (op === '+') {
    if (a.t === 'num' && b.t === 'num') return { t: 'num', v: a.v + b.v };
    if (a.t === 'money' && b.t === 'money' && a.cur === b.cur)
      return { t: 'money', cents: a.cents + b.cents, cur: a.cur };
    if (a.t === 'date' && b.t === 'num') return { t: 'date', v: addDays(a.v, b.v) };
    if (a.t === 'num' && b.t === 'date') return { t: 'date', v: addDays(b.v, a.v) };
    if (a.t === 'text' && b.t === 'text') return { t: 'text', v: a.v + b.v };
    return undefined;
  }
  if (op === '-') {
    if (a.t === 'num' && b.t === 'num') return { t: 'num', v: a.v - b.v };
    if (a.t === 'money' && b.t === 'money' && a.cur === b.cur)
      return { t: 'money', cents: a.cents - b.cents, cur: a.cur };
    if (a.t === 'date' && b.t === 'num') return { t: 'date', v: addDays(a.v, -b.v) };
    if (a.t === 'date' && b.t === 'date') return { t: 'num', v: days(b.v, a.v) };
    return undefined;
  }
  if (op === '*') {
    if (a.t === 'num' && b.t === 'num') return { t: 'num', v: a.v * b.v };
    if (a.t === 'money' && b.t === 'num')
      return { t: 'money', cents: Math.round(a.cents * b.v), cur: a.cur };
    if (a.t === 'num' && b.t === 'money')
      return { t: 'money', cents: Math.round(b.cents * a.v), cur: b.cur };
    return undefined;
  }
  // Division: never by zero.
  if (a.t === 'num' && b.t === 'num') return b.v === 0 ? undefined : { t: 'num', v: a.v / b.v };
  if (a.t === 'money' && b.t === 'num')
    return b.v === 0 ? undefined : { t: 'money', cents: Math.round(a.cents / b.v), cur: a.cur };
  if (a.t === 'money' && b.t === 'money' && a.cur === b.cur)
    return b.cents === 0 ? undefined : { t: 'num', v: a.cents / b.cents };
  return undefined;
}

/** -1, 0 or 1 for two values of the same kind; undefined when they cannot be compared. */
function order(a: Cv, b: Cv): number | undefined {
  if (a.t === 'num' && b.t === 'num') return Math.sign(a.v - b.v);
  if (a.t === 'money' && b.t === 'money' && a.cur === b.cur) return Math.sign(a.cents - b.cents);
  if (a.t === 'date' && b.t === 'date') return a.v < b.v ? -1 : a.v > b.v ? 1 : 0;
  if (a.t === 'text' && b.t === 'text') return a.v.localeCompare(b.v);
  if (a.t === 'bool' && b.t === 'bool') return a.v === b.v ? 0 : a.v ? 1 : -1;
  return undefined;
}

function compare(op: string, a: Cv, b: Cv): Cv | undefined {
  const o = order(a, b);
  if (o === undefined) return undefined;
  const v =
    op === '='
      ? o === 0
      : op === '!='
        ? o !== 0
        : op === '<'
          ? o < 0
          : op === '<='
            ? o <= 0
            : op === '>'
              ? o > 0
              : o >= 0;
  return { t: 'bool', v };
}

/** The smallest or largest of values of one kind; undefined when kinds differ. */
function extreme(list: Cv[], sign: 1 | -1): Cv | undefined {
  let best: Cv | undefined;
  for (const cv of list) {
    if (!best) {
      best = cv;
      continue;
    }
    const o = order(cv, best);
    if (o === undefined) return undefined;
    if (o * sign > 0) best = cv;
  }
  return best;
}

/** Evaluates a parsed formula. `get` gives a field's value; anything impossible gives undefined. */
export function evaluate(
  node: Node,
  get: (key: string) => Cv | undefined,
  today: string,
): Cv | undefined {
  const ev = (x: Node) => evaluate(x, get, today);
  switch (node.n) {
    case 'lit':
      return node.v;
    case 'ref':
      return get(node.key);
    case 'neg': {
      const a = ev(node.a);
      if (a?.t === 'num') return { t: 'num', v: -a.v };
      if (a?.t === 'money') return { t: 'money', cents: -a.cents, cur: a.cur };
      return undefined;
    }
    case 'not': {
      const a = ev(node.a);
      return a?.t === 'bool' ? { t: 'bool', v: !a.v } : undefined;
    }
    case 'bin': {
      const a = ev(node.a);
      const b = ev(node.b);
      if (!a || !b) return undefined;
      if (node.op === 'and' || node.op === 'or')
        return a.t === 'bool' && b.t === 'bool'
          ? { t: 'bool', v: node.op === 'and' ? a.v && b.v : a.v || b.v }
          : undefined;
      if (['+', '-', '*', '/'].includes(node.op)) return arith(node.op, a, b);
      return compare(node.op, a, b);
    }
    case 'call': {
      const args = node.args;
      switch (node.fn) {
        case 'today':
          return { t: 'date', v: today };
        case 'empty':
          return { t: 'bool', v: ev(args[0]!) === undefined };
        case 'if': {
          const c = ev(args[0]!);
          if (c?.t !== 'bool') return undefined;
          return ev(c.v ? args[1]! : args[2]!);
        }
        case 'days': {
          const a = ev(args[0]!);
          const b = args[1] ? ev(args[1]) : undefined;
          if (a?.t !== 'date') return undefined;
          if (!args[1]) return { t: 'num', v: days(today, a.v) };
          return b?.t === 'date' ? { t: 'num', v: days(a.v, b.v) } : undefined;
        }
        case 'round': {
          const a = ev(args[0]!);
          const n = args[1] ? ev(args[1]) : { t: 'num' as const, v: 0 };
          if (n?.t !== 'num') return undefined;
          const places = Math.max(0, Math.min(9, Math.trunc(n.v)));
          if (a?.t === 'num') return { t: 'num', v: Number(a.v.toFixed(places)) };
          if (a?.t === 'money') {
            const step = 10 ** Math.max(0, 2 - places);
            return { t: 'money', cents: Math.round(a.cents / step) * step, cur: a.cur };
          }
          return undefined;
        }
        case 'abs': {
          const a = ev(args[0]!);
          if (a?.t === 'num') return { t: 'num', v: Math.abs(a.v) };
          if (a?.t === 'money') return { t: 'money', cents: Math.abs(a.cents), cur: a.cur };
          return undefined;
        }
        default: {
          const list = args.map(ev);
          if (list.some((x) => x === undefined)) return undefined;
          return extreme(list as Cv[], node.fn === 'max' ? 1 : -1);
        }
      }
    }
  }
}

// ---- Rollups ---------------------------------------------------------------------------------

export const ROLLUP_OPS = ['count', 'share', 'sum', 'avg', 'min', 'max'] as const;
export type RollupOp = (typeof ROLLUP_OPS)[number];

/**
 * A rollup over the linked entries' values (one item per linked entry, undefined when it has no
 * value). Count counts entries; sum and average need numbers or amounts of one currency, or
 * the rate of each other one (« 1 USD = 0.92 EUR »): without it there is no result, never a false one;
 * minimum and maximum also take dates. A share is the percentage `items` are of `all` (spec 041). A sum over nothing is zero, in `currency` for an amount.
 */
export function rollup(
  op: RollupOp,
  items: (Cv | undefined)[],
  zero: { kind: string; currency?: string; rates?: Record<string, number> | undefined },
  all = items.length,
): Cv | undefined {
  if (op === 'count') return { t: 'num', v: items.length };
  if (op === 'share') return all ? { t: 'num', v: (items.length / all) * 100 } : undefined;
  const known = items.filter((x): x is Cv => x !== undefined);
  const mixed = new Set(known.flatMap((x) => (x.t === 'money' && x.cents ? [x.cur] : []))).size > 1;
  const list = mixed ? known.map((x) => converted(x, zero.currency, zero.rates)) : known;
  if (list.some((x) => x === undefined)) return undefined;
  return folded(op, list as Cv[], zero);
}

/** An amount in the total's own currency, at the rate the person gave; undefined without one. */
function converted(
  cv: Cv,
  into: string | undefined,
  rates: Record<string, number> | undefined,
): Cv | undefined {
  if (cv.t !== 'money' || !into || cv.cur === into) return cv;
  if (!cv.cents) return { ...cv, cur: into };
  const rate = rates?.[cv.cur];
  return rate ? { t: 'money', cents: Math.round(cv.cents * rate), cur: into } : undefined;
}

function folded(
  op: RollupOp,
  list: Cv[],
  zero: { kind: string; currency?: string },
): Cv | undefined {
  if (op === 'min' || op === 'max') return extreme(list, op === 'max' ? 1 : -1);
  if (!list.length)
    return op === 'sum'
      ? zero.kind === 'money'
        ? { t: 'money', cents: 0, cur: zero.currency ?? 'EUR' }
        : { t: 'num', v: 0 }
      : undefined;
  let total: Cv | undefined = list[0];
  for (const cv of list.slice(1)) total = total && arith('+', total, cv);
  if (!total || (total.t !== 'num' && total.t !== 'money')) return undefined;
  if (op === 'sum') return total;
  return arith('/', total, { t: 'num', v: list.length });
}

/**
 * The computed values of an entry: its rollups (given, computed by who can read other entries) and
 * its formulas, which may read stored values, rollups and other formulas. Only defined results.
 */
export function computeEntry(
  fields: FieldLike[],
  values: Record<string, unknown>,
  rollups: Record<string, Cv | undefined>,
  today: string,
): Record<string, StoredValue> {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const memo = new Map<string, Cv | undefined>();
  const open = new Set<string>();
  const get = (key: string): Cv | undefined => {
    if (memo.has(key)) return memo.get(key);
    const field = byKey.get(key);
    if (!field || open.has(key)) return undefined;
    let cv: Cv | undefined;
    if (field.kind === 'rollup') cv = rollups[key];
    else if (field.kind === 'formula') {
      open.add(key);
      const parsed = parseFormula(field.expr ?? '');
      cv = 'node' in parsed ? evaluate(parsed.node, get, today) : undefined;
      open.delete(key);
    } else cv = cvOf(field, values[key]);
    memo.set(key, cv);
    return cv;
  };
  const out: Record<string, StoredValue> = {};
  for (const field of fields) {
    if (field.kind !== 'rollup' && field.kind !== 'formula') continue;
    const cv = get(field.key);
    if (cv) out[field.key] = storedOf(cv);
  }
  return out;
}

/** Whether a field's value is computed, never written. */
export const isComputed = (field: { kind: string }) =>
  field.kind === 'rollup' || field.kind === 'formula';
