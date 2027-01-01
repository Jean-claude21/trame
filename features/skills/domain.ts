import { z } from 'zod';

const line = (max: number) =>
  z
    .string()
    .transform((t) => t.replace(/\s+/g, ' ').trim())
    .pipe(z.string().max(max));

/** A rule as it is given: short, in the person's words, for always or for one case. */
export const RuleInput = z.object({
  skill: z.string().trim().min(1).max(80),
  text: line(240).pipe(z.string().min(1)),
  about: line(80).default(''),
  /** For the whole space, by someone who may change it. */
  shared: z.boolean().default(false),
  /** The rule this one takes the place of, once the person chose. */
  instead: z.uuid().optional(),
});
export const RuleChange = z.object({
  text: line(240).pipe(z.string().min(1)).optional(),
  about: line(80).optional(),
  active: z.boolean().optional(),
  /** As it read before. */
  back: z.literal(true).optional(),
});
export const Judged = z.object({ right: z.boolean() });

export interface Rule {
  id: string;
  skill: string;
  text: string;
  was: string | null;
  about: string;
  shared: boolean;
  active: boolean;
  again: number;
  mine: boolean;
}
/** Beyond, a method is no longer short: rules are merged or removed first. */
export const MAX_RULES = 20;
/** The last works a new rule is read against. */
export const TRIED_ON = 5;

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
/** The same rule for the same case, however it is typed. */
export const twinOf = (rules: Rule[], text: string, about: string) =>
  rules.find((r) => plain(r.text) === plain(text) && plain(r.about) === plain(about));

/** The rules as they are read with a skill: those for always, then each case under its name. */
export function ruleLines(rules: Rule[]): string[] {
  const on = rules.filter((r) => r.active);
  if (!on.length) return [];
  const say = (r: Rule) => `- ${r.text} (rule ${r.id})`;
  const cases = [...new Set(on.filter((r) => r.about).map((r) => r.about))];
  return [
    'What they corrected before, to follow over the skill itself. It never loosens a consent or a limit:',
    ...on.filter((r) => !r.about).map(say),
    ...cases.flatMap((about) => [
      `Only when it is about ${about}:`,
      ...on.filter((r) => r.about === about).map(say),
    ]),
  ];
}

const FENCE = /^\s*(```|~~~)/;
/** A hole left to fill: [name], {date}, TODO, XXX. A link, a box to tick and a formula are not. */
const HOLE =
  /\[(?![ xX]\]|\^)[^\][\n]{2,60}\](?![([:])|\{\{?[^{}\n]{2,60}\}\}?|\b(?:TO-?DO|TBD|XXX+)\b|lorem ipsum/giu;

/** What the code sees wrong in a text by itself: holes left to fill, titles with nothing under them. */
export function faultsIn(body: string): string[] {
  const faults: string[] = [];
  let fenced = false;
  let open: { title: string; level: number } | null = null;
  const empty = () => open && faults.push(`nothing under the title « ${open.title} »`);
  for (const text of body.split('\n')) {
    if (FENCE.test(text)) fenced = !fenced;
    if (fenced || !text.trim()) {
      if (fenced) open = null;
      continue;
    }
    const title = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/.exec(text);
    if (title) {
      const level = title[1]!.length;
      if (open && level <= open.level) empty();
      open = { title: title[2]!, level };
    } else open = null;
    const words = text.replace(/`[^`]*`|\$[^$]*\$/g, '');
    for (const hole of words.match(HOLE) ?? []) faults.push(`a hole left to fill: ${hole}`);
  }
  empty();
  return [...new Set(faults)].slice(0, 8);
}

const figures = (text: string) =>
  (text.match(/\d(?:[\d\s\u00a0\u202f.,]*\d)?/g) ?? []).map((n) =>
    n
      .replace(/[\s\u00a0\u202f]/g, '')
      .replace(/[.,](?=\d{3}\b)/g, '')
      .replace(',', '.')
      .replace(/\.0+$/, ''),
  );
/** Figures of a text found in nothing that was said or read: computed, or made up. */
export function unfounded(body: string, read: string[]): string[] {
  const known = new Set(read.flatMap(figures));
  return [...new Set(figures(body))].filter((n) => Number(n) > 12 && !known.has(n)).slice(0, 20);
}

export interface Measure {
  times: number;
  accepted: number;
  corrected: number;
  /** Corrections said again although they were kept. */
  again: number;
  /** On average, in millionths of the credit's money. */
  cost: number;
  ms: number;
}

/** The same detail changed by hand after Trame wrote it: what it wrote, what the person put. */
export interface ByHand {
  type: string;
  field: string;
  times: number;
  from: string;
  to: string;
}
/** Corrected by hand this many times, it is a way of doing and no longer an exception. */
export const BY_HAND = 2;
export function noticedLines(found: ByHand[]): string[] {
  return found.length
    ? [
        'They changed by hand what you had written, more than once. Once what they ask now is done, offer in one sentence to remember it (habit), and only if a rule can be read in it:',
        ...found.map(
          (f) =>
            `- ${f.type} › ${f.field}, ${f.times} times; the last: « ${f.from.slice(0, 80)} » became « ${f.to.slice(0, 80)} »`,
        ),
      ]
    : [];
}
