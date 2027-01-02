/** A computed value while it is worked on. */
export type Cv =
  | { t: 'num'; v: number }
  | { t: 'money'; cents: number; cur: string }
  /** `YYYY-MM-DD`, or `YYYY-MM-DDTHH:MM` when it carries an hour. */
  | { t: 'date'; v: string }
  | { t: 'bool'; v: boolean }
  | { t: 'text'; v: string };

/** What the engine needs to know of a field. */
export interface FieldLike {
  key: string;
  kind: string;
  currency?: string | undefined;
  expr?: string | undefined;
}

export type Node =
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
