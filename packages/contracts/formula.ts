import { type FieldLike, type Cv, type Node, parseFormula } from './formula-parse.ts';

/** A value as stored, the form the rest of Trame reads. */
export type StoredValue = string | number | boolean | { amount: string; currency: string };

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
