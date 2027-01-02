import { z } from 'zod';

/** What Trame does by itself that a step may use; what is final stays with the person. */
export const GESTURES = ['find', 'count', 'show', 'remember', 'search_web', 'compute'] as const;

const Common = {
  /** What it does, in the person's words: its line on the screen. */
  name: z.string().trim().min(1).max(120),
  /** Done once for each of a list an earlier step gave, as `{1.items}`. */
  each: z.string().trim().max(200).optional(),
  /** Waits for the person's word before it goes, whatever its rights are. */
  asks: z.boolean().default(false),
};
export const Step = z.discriminatedUnion('use', [
  z.object({
    use: z.literal('tool'),
    ...Common,
    tool: z.string().min(1).max(200),
    action: z.string().min(1).max(200),
    input: z.record(z.string(), z.unknown()).default({}),
  }),
  z.object({
    use: z.literal('trame'),
    ...Common,
    gesture: z.enum(GESTURES),
    input: z.record(z.string(), z.unknown()).default({}),
  }),
  z.object({
    use: z.literal('think'),
    ...Common,
    /** What to think about, with `{1}` for what the first step gave. */
    ask: z.string().trim().min(1).max(4000),
    /** Named answers to give, each of a kind, so that the next steps can use them. */
    gives: z
      .record(
        z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
        z.enum(['text', 'number', 'yes_no', 'list']),
      )
      .optional(),
    /** Many things to weigh at once: the strong AI does it. */
    hard: z.boolean().optional(),
  }),
]);
export type Step = z.infer<typeof Step>;
export const WorkInput = z.object({
  name: z.string().trim().min(1).max(120),
  steps: z.array(Step).min(1).max(12),
  timeZone: z.string().min(1).max(64).default('UTC'),
});

/** As it is kept: whether the step only reads was settled when it was checked. */
export type KeptStep = Step & {
  reads: boolean;
  /** Shown as it is before it leaves, whatever its rights are (spec 104). */
  shown?: boolean;
  /** Waits a little before it leaves, so that the person can stop it (spec 115). */
  soon?: boolean;
  /** What the steps after it read in each item of its lists. */
  wanted?: Record<string, string[]>;
};
export type WorkState = 'running' | 'waiting' | 'done' | 'failed' | 'stopped';
export type UnitState = 'next' | 'running' | 'waiting' | 'unsure' | 'done' | 'failed' | 'skipped';
export interface Unit {
  id: string;
  step: number;
  item: number;
  input: Record<string, unknown>;
  state: UnitState;
  tries: number;
  callId: string | null;
  result: string | null;
  detail: string | null;
}

/** What a routine sends alone waits this long first. */
export const SPARE_MS = 10 * 60_000;
/** Above this many at once, the person is asked first. */
export const MANY = 10;
/** What one work may cost before asking, in millionths of a euro; a yes gives it as much again. */
export const MOST_MICRO = 250_000;
/** The most one step may do, even after a yes. */
export const MOST = 100;
/** What reads is tried again; what acts never is, by itself. A program is put right within its own step. */
export const triesOf = (step: { reads: boolean; gesture?: string }) =>
  step.reads && step.gesture !== 'compute' ? 3 : 1;

/** What a step gave, to be read by the next ones: its structure when it has one. */
export function valueOf(text: string | null): unknown {
  if (!text) return '';
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** Follows `a.0.b` in a value; undefined when it leads nowhere. */
export function at(value: unknown, path: string[]): unknown {
  let here = value;
  for (const key of path) {
    if (here === null || typeof here !== 'object' || !Object.hasOwn(here, key)) return undefined;
    here = (here as Record<string, unknown>)[key];
  }
  return here;
}

/** What a value says inside a sentence, kept by what woke the work: `{cost: '150,00 €'}`. */
export const SAID = '$said';

const WORD = /\{(item|\d{1,2})((?:\.[^{}.\s]+)*)\}/g;
export class Missing extends Error {
  constructor(readonly word: string) {
    super(`missing ${word}`);
  }
}

/**
 * Puts what earlier steps gave in the place of `{1.path}` and `{item.path}`. A word alone keeps its kind (a
 * number stays one); inside a sentence it is written out. One that leads nowhere stops the step: nothing
 * is ever sent with a hole in it.
 */
export function filled(input: unknown, given: Record<string, unknown>): unknown {
  const read = (word: string, from: string, rest: string) => {
    const found = at(given[from], rest.split('.').slice(1));
    if (found === undefined || found === null) throw new Missing(word);
    return found;
  };
  if (typeof input === 'string') {
    const only = new RegExp(`^${WORD.source}$`).exec(input);
    if (only) return read(only[0], only[1]!, only[2]!);
    return input.replace(WORD, (word, from: string, rest: string) => {
      const said = at(given[from], [SAID, rest.slice(1)]);
      if (typeof said === 'string') return said;
      const found = read(word, from, rest);
      return typeof found === 'string' ? found : JSON.stringify(found);
    });
  }
  if (Array.isArray(input)) return input.map((one) => filled(one, given));
  if (input && typeof input === 'object')
    return Object.fromEntries(Object.entries(input).map(([k, v]) => [k, filled(v, given)]));
  return input;
}

/** The parts a step reads in others, as `[step, 'part', 'rest']`; `item` is the one it is done for. */
function partsRead(step: Step): { from: string; path: string[] }[] {
  const text = JSON.stringify([step.each ?? '', step.use === 'think' ? step.ask : step.input]);
  return [...text.matchAll(WORD)].map((m) => ({ from: m[1]!, path: m[2]!.split('.').slice(1) }));
}
/**
 * The first step that could not be done, by its number, and why: it reads a step that is not before it, or a
 * part nobody gives. Said before anything starts, so that it can be put right.
 */
export function wrongStep(steps: Step[], about = false): { step: number; why: string } | null {
  for (const [i, step] of steps.entries())
    for (const { from, path } of partsRead(step)) {
      const wrong = (why: string) => ({ step: i + 1, why });
      if (from === 'item') {
        if (!step.each) return wrong('{item} without each');
        continue;
      }
      if (from === '0' && about) continue;
      const source = steps[Number(from) - 1];
      if (!source || Number(from) > i) return wrong(`{${from}} is not before it`);
      if (!path.length || source.use === 'tool' || source.each) continue;
      const gives = source.use === 'think' ? Object.keys(source.gives ?? {}) : [];
      if (!gives.includes(path[0]!))
        return wrong(
          `step ${from} gives no part ${path[0]}: ${gives.length ? `it gives ${gives.join(', ')}` : 'it gives plain words; a think step with gives takes the parts out'}`,
        );
    }
  return null;
}

/** The parts of what woke it that the steps read: `{0.title}` gives `title`. */
export const aboutRead = (steps: Step[]): string[] => [
  ...new Set(
    steps.flatMap((s) => partsRead(s).flatMap((p) => (p.from === '0' ? p.path.slice(0, 1) : []))),
  ),
];

/** How far a work may go by itself: it asks before all it does, before what leaves, or only as its services do. */
export const LEVELS = ['propose', 'ask', 'alone'] as const;
export type Level = (typeof LEVELS)[number];
export const heldBy = (
  level: Level,
  step: Step,
  reads: boolean,
): { shown?: boolean; asks?: boolean } =>
  reads || level === 'alone'
    ? {}
    : step.use === 'tool'
      ? { shown: true }
      : level === 'propose'
        ? { asks: true }
        : {};

/** What the steps after one expect of each item of its lists: `{ideas: ['title', 'note']}`. */
export function wantedOf(steps: Step[], index: number): Record<string, string[]> {
  const wanted: Record<string, string[]> = {};
  for (const step of steps.slice(index + 1)) {
    const list = new RegExp(`^\\{?${index + 1}\\.([a-z0-9_]+)\\}?$`).exec(step.each ?? '')?.[1];
    if (!list) continue;
    const parts = partsRead(step).flatMap((p) => (p.from === 'item' ? p.path.slice(0, 1) : []));
    wanted[list] = [...new Set([...(wanted[list] ?? []), ...parts])];
  }
  return wanted;
}

/** What one doing of a step takes. */
export const asked = (step: Step): Record<string, unknown> =>
  step.use === 'think' ? { ask: step.ask } : step.input;

/** What the steps done so far gave, by their number. */
export function givenBy(steps: KeptStep[], units: Unit[]): Record<string, unknown> {
  return Object.fromEntries(
    steps.map((step, i) => {
      const mine = units.filter((u) => u.step === i && u.state === 'done');
      const values = mine.sort((a, b) => a.item - b.item).map((u) => valueOf(u.result));
      return [String(i + 1), step.each ? values : values[0]];
    }),
  );
}

export type StepState = 'next' | 'running' | 'waiting' | 'unsure' | 'done' | 'partly' | 'failed';
/** Where a step stands, from its doings. */
export function stateOf(units: { state: UnitState }[]): StepState {
  const has = (s: UnitState) => units.some((u) => u.state === s);
  if (!units.length) return 'next';
  if (has('unsure')) return 'unsure';
  if (has('running')) return 'running';
  if (has('next')) return 'running';
  if (has('waiting')) return 'waiting';
  const done = units.filter((u) => u.state === 'done').length;
  return done === units.length ? 'done' : done ? 'partly' : 'failed';
}

/** What a doing found running after a stop becomes: again, settled by its call, or a question. */
export function afterStop(
  reads: boolean,
  call: { id: string; state: string } | null,
  outside: boolean,
): 'next' | 'unsure' | 'done' | 'failed' | 'waiting' {
  if (reads) return 'next';
  if (!outside) return 'unsure';
  // Never written down: it never left.
  if (!call) return 'next';
  return call.state === 'running'
    ? 'unsure'
    : call.state === 'done'
      ? 'done'
      : call.state === 'waiting'
        ? 'waiting'
        : 'failed';
}

export const Decision = z.object({
  /** go: do it; again: start again what failed or is unsure; done: it is done already; stop. */
  answer: z.enum(['go', 'again', 'done', 'stop']),
});
