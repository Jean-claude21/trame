import { z } from 'zod';

/** What doing it changes: nothing, something in Trame, or something outside. */
export const Effect = z.enum(['reads', 'writes', 'acts']);
/** How far one may lean on it: Trame's own, connected by the person, or never seen working. */
export const Trust = z.enum(['verified', 'connected', 'new']);
/** What stands between the person and this, if anything. */
export const Way = z.enum(['ready', 'refused', 'paused', 'sign_in', 'connect']);
export type Way = z.infer<typeof Way>;

/** One thing that can be done, whoever does it. The same card for all (spec 102). */
export const Ability = z.strictObject({
  /** `trame:<gesture>`, `<tool>:<action>`, or `offer:<preset>`. */
  id: z.string().min(1).max(300),
  name: z.string().min(1).max(300),
  description: z.string().max(4000),
  input: z.record(z.string(), z.unknown()),
  effect: Effect,
  /** Asked again after a failure: only what reads, so that nothing ever leaves twice. */
  again: z.boolean(),
  consent: z.enum(['yes', 'ask', 'no']),
  /** Millionths of a euro of the person's services credit, at most; null when it takes none. */
  price: z.number().nonnegative().nullable(),
  trust: Trust,
  way: Way,
  by: z.strictObject({
    kind: z.enum(['trame', 'service', 'offer']),
    name: z.string().min(1).max(60),
    /** What an assistant names to use it, or the offer to connect. */
    use: z.string().max(200),
    /** The person's own account there, rather than one of Trame's. */
    own: z.boolean(),
  }),
});
export type Ability = z.infer<typeof Ability>;

interface Action {
  name: string;
  title: string;
  description: string;
  schema: Record<string, unknown>;
  reads: boolean;
  right: 'yes' | 'ask' | 'no';
  price?: number;
  upTo?: number;
}
interface Connected {
  id: string;
  name: string;
  state: 'sign_in' | 'connected' | 'broken';
  paused: boolean;
  actions: Action[];
}

/** The card of an action a connected service declares. `worked`: it did once for this person. */
export function ofAction(
  tool: Connected,
  action: Action,
  house: boolean,
  worked: boolean,
): Ability {
  return {
    id: `${tool.id}:${action.name}`,
    name: (action.title || action.name).slice(0, 300),
    description: action.description.slice(0, 4000),
    input: action.schema,
    effect: action.reads ? 'reads' : 'acts',
    again: action.reads,
    consent: action.right,
    price: action.price ?? action.upTo ?? null,
    trust: house ? 'verified' : worked ? 'connected' : 'new',
    way:
      action.right === 'no'
        ? 'refused'
        : tool.paused
          ? 'paused'
          : tool.state === 'connected'
            ? 'ready'
            : 'sign_in',
    by: { kind: 'service', name: tool.name, use: action.name, own: !house },
  };
}

/** The card of a service offered by name and not connected: what it reaches, not each action. */
export const ofOffer = (offer: { id: string; name: string; covers?: string }): Ability => ({
  id: `offer:${offer.id}`,
  name: offer.name,
  description: offer.covers ?? '',
  input: {},
  effect: 'reads',
  again: true,
  consent: 'ask',
  price: null,
  trust: 'new',
  way: 'connect',
  by: { kind: 'offer', name: offer.name, use: offer.id, own: true },
});

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Words that say nothing of a need. */
const EMPTY = new Set(
  'the and for with from that this into one some any all their them they what when get make have about each every'.split(
    ' ',
  ),
);
/** The stem that `booking`, `booked` and `books` share, roughly. */
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ies|ed|es|s|e|y)$/, '') : w);
const wordsOf = (s: string) =>
  fold(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !EMPTY.has(w))
    .map(stem);

const NEAR: Record<Way, number> = { ready: 0, paused: 1, sign_in: 1, connect: 2, refused: 3 };

/**
 * The cards closest to a need. At least half of its words must be found, so that one common word never
 * brings an unrelated card. Of two as close: the one they
 * named, the nearest to ready, the person's own account, the cheaper.
 */
export function nearest(cards: Ability[], need: string, most = 8): Ability[] {
  const wanted = [...new Set(wordsOf(need))];
  if (!wanted.length) return [];
  const found = cards
    .map((card) => {
      const label = new Set(wordsOf(`${card.name} ${card.by.use} ${card.by.name}`));
      const body = new Set(wordsOf(card.description));
      const held = wanted.filter((w) => label.has(w) || body.has(w));
      const score = wanted.reduce((n, w) => n + (label.has(w) ? 3 : body.has(w) ? 1 : 0), 0);
      // A service they name is the one they mean, whatever else they said.
      const named =
        card.by.kind !== 'trame' && wordsOf(card.by.name).some((w) => wanted.includes(w));
      return { card, score, named, enough: named || held.length * 2 >= wanted.length };
    })
    .filter(({ enough }) => enough);
  // One far behind the best is another thing, however ready it is.
  const best = Math.max(0, ...found.map((f) => f.score));
  return found
    .filter(({ score, named }) => named || score * 2 >= best)
    .sort(
      (a, b) =>
        Number(b.named) - Number(a.named) ||
        NEAR[a.card.way] - NEAR[b.card.way] ||
        b.score - a.score ||
        Number(b.card.by.own) - Number(a.card.by.own) ||
        (a.card.price ?? 0) - (b.card.price ?? 0),
    )
    .slice(0, most)
    .map(({ card }) => card);
}

const WAY: Record<Way, (c: Ability) => string> = {
  ready: (c) => (c.consent === 'ask' ? 'ready, asks the person first' : 'ready'),
  refused: () => 'the person refused it: never do it, say so',
  paused: (c) => `${c.by.name} is paused: the person resumes it in Settings › Services`,
  sign_in: (c) => `the person must sign in to ${c.by.name} again, in Settings › Services`,
  connect: (c) =>
    `not connected: when they need it, call tools {connect:"${c.by.use}"} at once, which shows them its card; never only say it is not connected`,
};

/** The cards in words, for an assistant. */
export const cardLines = (cards: Ability[]) =>
  cards.map((c) => {
    const how =
      c.by.kind === 'trame'
        ? `Trame, ${c.by.use}`
        : c.by.kind === 'offer'
          ? c.by.name
          : `use_tool {tool:"${c.by.name}", action:"${c.by.use}"}`;
    const cost = c.price ? `, up to ${c.price / 1e6} € of their services credit` : '';
    return `- ${c.name} [${WAY[c.way](c)}${cost}${c.trust === 'new' && c.way === 'ready' ? ', never used yet' : ''}] ${how}: ${c.description.replace(/\s+/g, ' ').slice(0, 300)}${
      c.by.kind === 'service' && c.way === 'ready' ? `\n  input: ${JSON.stringify(c.input)}` : ''
    }`;
  });

/** What to say when no card fits: no invention, the rest of the work, and the need noted after a yes. */
export const NOTHING =
  'No service here does this. 0. A site does it and you hold browse: do it there now, and stop here. 1. If a catalogue is connected, search it first. 2. Do the rest of what they asked. 3. Say plainly, in one sentence, what cannot be done; never invent a result nor a way. 4. In the same turn call manage {action:"need_note", input:{need:"<in English, two to six words, nothing personal>"}}: it notes nothing, it waits for their yes. Then end by asking, once, whether to tell the team, who write to them when it can be done.';

/** A need as it is noted: a few plain words, never an address, a link nor a number of three digits or more. */
export const Need = z
  .string()
  .transform((s) => s.replace(/\s+/g, ' ').trim().toLowerCase())
  .pipe(
    z
      .string()
      .min(3)
      .max(80)
      .regex(/^(?!.*\d(?:[ .-]?\d){2})[^@/\\]+$/),
  );
