import { z } from 'zod';
import { Visual, FILE_FORMATS } from '@trame/contracts';

export interface ToolDef {
  name: string;
  description: string;
  schema: Record<string, unknown>;
}
export type Item =
  | { kind: 'said'; who: 'person' | 'trame'; text: string }
  | { kind: 'kept'; item: unknown }
  | { kind: 'result'; id: string; text: string };

/** The model behind Trame's AI, written by an adapter: words in, words and calls out, with its cost. */
export interface Brain {
  think(ask: {
    instructions: string;
    items: Item[];
    tools: ToolDef[];
    /** Only words this time; the tools stay told, so that what came before stays valid. */
    quiet?: boolean | undefined;
    cacheKey: string;
    onText?: ((delta: string) => void) | undefined;
    signal?: AbortSignal | undefined;
  }): Promise<{
    text: string;
    calls: { id: string; name: string; args: Record<string, unknown> }[];
    kept: unknown[];
    /** Millionths of a dollar. */
    cost: number;
  }>;
  look(ask: {
    bytes: Uint8Array;
    mime: string;
    name: string;
    question: string;
  }): Promise<{ text: string; cost: number }>;
  /** Answers one question from the internet, knowing nothing else (spec 071). */
  search?(ask: {
    question: string;
    locale: string;
  }): Promise<{ text: string; sources: Source[]; cost: number }>;
}
/** One model a person may choose: prices per million tokens, in the money of its maker. */
export interface OwnModel {
  id: string;
  name: string;
  /** Who made it, when the service carries several makers. */
  by?: string | undefined;
  input: number;
  output: number;
  sees?: boolean | undefined;
}
/** What a day may cost, by the money the person pays in. */
export const OWN_LIMITS = {
  USD: { min: 0.1, max: 100, first: 2 },
  XOF: { min: 50, max: 50_000, first: 1000 },
} as const;
export type Money = keyof typeof OWN_LIMITS;

/** Who answers with a person's own key: a maker, a router, any service. Written by an adapter. */
export interface OwnMaker {
  id: string;
  name: string;
  /** Where the person gets a key. */
  keys?: string;
  /** One key for the models of many makers (spec 091). */
  router?: boolean;
  /** Any service: the person gives its address, the model and its prices. */
  open?: boolean;
  /** Dollars, unless said. */
  money?: Money;
  /** The first one is chosen unless the person says otherwise. */
  models: OwnModel[] | (() => Promise<OwnModel[]>);
  brain(key: string, model: OwnModel, address?: string): Brain;
}
const price = z.number().min(0).max(1_000_000);
export const OwnAiInput = z.object({
  maker: z.string().max(40),
  model: z.string().trim().min(1).max(200),
  /** Left out: the one already kept. */
  key: z
    .string()
    .trim()
    .regex(/^[\x21-\x7e]{10,400}$/)
    .optional(),
  /** A day, at most, in the money of the maker. */
  limit: z.number().positive(),
  /** Only for any other service. */
  service: z
    .object({
      name: z.string().trim().min(1).max(60),
      address: z.string().trim().max(300),
      input: price,
      output: price,
    })
    .optional(),
});

/** The base a service answers at, however the person copied it; null: not a public web address. */
export function serviceAddress(typed: string): string | null {
  try {
    const url = new URL(typed);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
      return null;
    return `${url.origin}${url.pathname}`.replace(/\/+(chat\/completions)?\/*$/, '');
  } catch {
    return null;
  }
}

/** A page an answer comes from. */
export interface Source {
  url: string;
  title: string;
}

const tokens = z.number().min(0).max(50_000_000).default(0);
/** What a call used beside its minutes: pictures sent, and tokens read again at each turn. */
export const VoiceUsed = z.object({
  seen: z.number().min(0).max(4000).default(0),
  text: tokens,
  audio: tokens,
  image: tokens,
  kept: tokens,
  /** Which of the ticket's voices answered. */
  door: z.number().int().min(0).max(5).default(0),
});
export type VoiceUsed = z.infer<typeof VoiceUsed>;

/** The voices offered, among all those of the service: three of women, three of men. */
export const VOICES = ['Kore', 'Aoede', 'Leda', 'Puck', 'Charon', 'Orus'] as const;
const Call = z.object({
  voice: z.enum(VOICES),
  /** How long Trame waits once they stop speaking. */
  patience: z.enum(['normal', 'quick', 'long']),
  /** Answers at once, or thinks a little first. */
  thinking: z.enum(['fast', 'deep']),
  /** Whether speaking over it makes it stop. */
  cuts: z.boolean(),
  /** How finely it reads the camera. */
  detail: z.enum(['normal', 'light']),
  /** Whether it speaks by itself when what it sees calls for it: it uses more. */
  watches: z.boolean(),
  /** Which camera a video call opens with; by itself, the one behind a phone, the only one of a computer. */
  camera: z.enum(['auto', 'back', 'front']),
});
/** How a person likes their calls (spec 129): nobody has to choose anything. */
export const CallSettings = z.object({
  voice: Call.shape.voice.default('Kore'),
  patience: Call.shape.patience.default('normal'),
  thinking: Call.shape.thinking.default('fast'),
  cuts: Call.shape.cuts.default(true),
  detail: Call.shape.detail.default('normal'),
  watches: Call.shape.watches.default(false),
  camera: Call.shape.camera.default('auto'),
});
export type CallSettings = z.infer<typeof CallSettings>;
/** What they change; null goes back to Trame's choice. */
export const CallChoice = z
  .object({
    voice: Call.shape.voice.nullable(),
    patience: Call.shape.patience.nullable(),
    thinking: Call.shape.thinking.nullable(),
    cuts: Call.shape.cuts.nullable(),
    detail: Call.shape.detail.nullable(),
    watches: Call.shape.watches.nullable(),
    camera: Call.shape.camera.nullable(),
  })
  .partial()
  .strict();

/** The voice behind a spoken conversation, written by an adapter. */
export interface Voice {
  /** A short-lived ticket whose words and tools are fixed: the key stays on the server. */
  ticket(ask: {
    instructions: string;
    tools: ToolDef[];
    set?: CallSettings;
    locale?: string;
  }): Promise<{ addresses: string[] }>;
  /** Millionths of a dollar for seconds heard and spoken. */
  price(heard: number, spoken: number): number;
  /** And for its camera, and what it reads again at each turn. */
  context(heard: number, used: VoiceUsed): number;
}

/** Writes out what a recording says, word for word, written by an adapter. */
export interface Ear {
  hear(sound: { bytes: Uint8Array; mime: string }): Promise<{ text: string; cost: number }>;
}
/** Says words aloud, written by an adapter: 16-bit sound at 24 kHz, as it is made. */
export interface Mouth {
  say(text: string, signal?: AbortSignal, voice?: string): AsyncIterable<Uint8Array>;
  /** Millionths of a dollar for so many bytes of sound. */
  price(bytes: number): number;
}
/** One piece of an answer said aloud: the next one is asked when it is nearly over. */
export const SayInput = z.object({
  text: z.string().trim().min(1).max(1500),
  /** Another voice than theirs, to hear it before choosing it. */
  voice: z.enum(VOICES).optional(),
});
/** A recording goes in one request, whose limit is 20 MB once encoded. */
export const MAX_HEARD_BYTES = 14_000_000;

/** Steps of one answer before Trame stops and says where it is. */
export const MAX_STEPS = 14;
/** And when it goes through a site: one gesture a step. */
export const BROWSE_STEPS = 40;
/** Messages of a conversation the model reads again. */
export const MEMORY = 24;
export const MAX_LOOK_BYTES = 15_000_000;

/** Words of a given file the model reads at once; the rest is read by parts. */
export const MAX_GIVEN_TEXT = 12_000;
/** One part of long words, saying how many there are. */
export function partOf(words: string, part: number): string {
  const parts = Math.max(1, Math.ceil(words.length / MAX_GIVEN_TEXT));
  const text = words.slice((part - 1) * MAX_GIVEN_TEXT, part * MAX_GIVEN_TEXT);
  return parts > 1 && text ? `${text}\n[part ${part} of ${parts}]` : text;
}

/** A file the person gave in the conversation: what was read in it stays, the file itself does not. */
export const GivenFile = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(200),
  mime: z.string().max(200),
  size: z.number().int().min(0),
  text: z.string().max(MAX_GIVEN_TEXT + 100),
});
export type GivenFile = z.infer<typeof GivenFile>;

/** Something shown or done beside the words, as it happens and as it is kept. */
export type Shown =
  | { kind: 'visual'; id: string; visual: Visual }
  | { kind: 'change'; id: string; state: 'applied' | 'proposed' }
  | { kind: 'call'; id: string }
  /** A service to connect, by what it is offered as (spec 102). */
  | { kind: 'connect'; id: string; name: string }
  /** A work in steps, followed and stopped from there (spec 103). */
  | { kind: 'work'; id: string }
  /** The person's browser at work: where it is, and why it waits for their hand (spec 109). */
  | { kind: 'browser'; id: string; at: string; title: string; wait: BrowserWait | null }
  /** A program run on the person's computer: followed, stopped, its files taken from there (spec 113). */
  | { kind: 'computer'; id: string; failed: boolean }
  /** The pages an answer comes from: always seen, whatever the words cite (spec 071). */
  | { kind: 'sources'; id: string; pages: Source[] }
  /** A connected service that worked for this answer, and what it did (spec 085). */
  | ({ kind: 'used'; id: string } & Service)
  /** The skill an answer followed, what its check still found wrong, the person's word on it (spec 108). */
  | {
      kind: 'followed';
      id: string;
      skill: string;
      name: string;
      faults: string[];
      state?: 'given' | 'accepted' | 'corrected' | undefined;
    }
  | ({ kind: 'file' } & GivenFile);

/** A connected service at work: its name, which one it is for its logo, what it does. */
export interface Service {
  name: string;
  preset: string | null;
  does: string;
}

/** What the console receives while Trame answers. */
export type TalkEvent =
  | { type: 'talk'; id: string; title: string }
  | { type: 'text'; delta: string }
  /** A step ended: what was said so far is its own paragraph. */
  | { type: 'step' }
  | { type: 'work'; tool: string; service?: Service }
  /** A diagram or a formula that could not be read, put right. */
  | { type: 'mended'; from: string; to: string }
  | { type: 'shown'; shown: Shown }
  | { type: 'end' }
  | { type: 'error'; code: string };

export const TalkInput = z
  .object({
    talk: z.uuid().optional(),
    text: z.string().trim().max(8000).default(''),
    /** What the person just accepted (a call to a tool, a proposed Change): Trame goes on from there. */
    after: z
      .union([
        z.object({ kind: z.enum(['call', 'change']), id: z.uuid() }),
        /** A service connected from the card, by what it is offered as. */
        z.object({ kind: z.literal('connect'), id: z.string().min(1).max(40) }),
        /** The hand on the browser given back. */
        z.object({ kind: z.literal('browser'), id: z.string().min(1).max(120) }),
      ])
      .optional(),
    files: z.array(GivenFile).max(6).default([]),
    /** What the person has on screen: Trame knows what « this » is. */
    on: z.string().max(300).default(''),
    /** The drawing in front of them, by its id in this conversation. */
    drawing: z.string().max(40).optional(),
    /** Said aloud by the person: the answer is read to them too. */
    spoken: z.boolean().default(false),
    timeZone: z.string().min(1).max(64).default('UTC'),
  })
  .refine((t) => t.text || t.files.length || (t.after && t.talk));
export const CallInput = z.object({
  talk: z.uuid().optional(),
  on: z.string().max(300).default(''),
  timeZone: z.string().min(1).max(64).default('UTC'),
});
export const AloudInput = z.object({
  name: z.string().min(1).max(40),
  args: z.record(z.string(), z.unknown()).default({}),
  /** What they look at, for the work given to the quiet half: it did not see it. */
  drawing: z.object({ id: z.string().min(1).max(40), visual: Visual }).optional(),
  /** The conversation, for its drawings, and its last words: some are not kept yet. */
  talk: z.uuid().optional(),
  said: z
    .array(z.object({ who: z.enum(['person', 'trame']), text: z.string().max(4000) }))
    .max(16)
    .default([]),
  timeZone: z.string().min(1).max(64).default('UTC'),
});
const ShownInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('visual'), id: z.string().min(1).max(40), visual: Visual }),
  z.object({
    kind: z.literal('change'),
    id: z.uuid(),
    state: z.enum(['applied', 'proposed']),
  }),
  z.object({ kind: z.literal('call'), id: z.uuid() }),
  z.object({
    kind: z.literal('connect'),
    id: z.string().min(1).max(40),
    name: z.string().max(60),
  }),
  z.object({
    kind: z.literal('used'),
    id: z.string().min(1).max(40),
    name: z.string().max(60),
    preset: z.string().max(40).nullable(),
    does: z.string().max(120),
  }),
  z.object({
    kind: z.literal('sources'),
    id: z.string().min(1).max(40),
    pages: z
      .array(
        z.object({
          url: z
            .url()
            .max(2000)
            .regex(/^https?:/),
          title: z.string().max(300),
        }),
      )
      .max(12),
  }),
  GivenFile.extend({ kind: z.literal('file') }),
]);
export const RenderInput = z.object({ visual: Visual, format: z.enum(FILE_FORMATS) });
/** What was said aloud since the last time, and for how long. */
/** A conversation's name, said by the person. */
export const TalkName = z.object({
  title: z
    .string()
    .transform((t) => t.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(1).max(80)),
});
export const HeardInput = z.object({
  /** The call is over: it can be named from what was said. */
  end: z.boolean().default(false),
  heard: z.number().min(0).max(4000).default(0),
  spoken: z.number().min(0).max(4000).default(0),
  used: VoiceUsed.optional(),
  said: z
    .array(
      z.object({
        who: z.enum(['person', 'trame']),
        text: z.string().trim().max(60_000),
        shown: z.array(ShownInput).max(20).default([]),
        /** False for an answer shown on the screen in the middle of a call. */
        spoken: z.boolean().default(true),
      }),
    )
    .max(60),
});

/** The shape meant when the model leaves out its kind, or gives it one level too high. */
export function meantVisual(args: Record<string, unknown>): unknown {
  const raw = (args.visual && typeof args.visual === 'object' ? args.visual : args) as Record<
    string,
    unknown
  >;
  if (typeof raw.kind === 'string') return raw;
  const marks: [string, string][] = [
    ['points', 'chart'],
    ['images', 'images'],
    ['sheets', 'document'],
    ['body', 'document'],
    ['collections', 'structure'],
    ['fields', 'question'],
    ['entries', 'entries'],
    ['view', 'view'],
  ];
  const kind = marks.find(([key]) => key in raw)?.[1];
  return kind ? { ...raw, kind } : raw;
}
export type BrowserWait = 'hand' | 'secret' | 'final' | 'asked';

/** What must never leave in a question: whose it is, how to reach them, what identifies them. */
export function privateIn(question: string, names: string[]): string | null {
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(question)) return 'an e-mail address';
  if (/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,}/i.test(question)) return 'an account number';
  // Nine digits or more, however spaced: a phone, a card, a file number.
  if (/(?:\d[\s.-]?){9,}/.test(question)) return 'a number that identifies someone';
  const words = ` ${plain(question)} `;
  const named = names.find((n) => plain(n).length > 2 && words.includes(` ${plain(n)} `));
  return named ? `the name ${named}` : null;
}
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
