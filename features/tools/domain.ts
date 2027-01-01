import { z } from 'zod';

/** What the person lets Trame do with one action: go, ask each time, or never. */
export const ToolRight = z.enum(['yes', 'ask', 'no']);
export type ToolRight = z.infer<typeof ToolRight>;

/** How it is spoken to: as a tool, as a plain web API, or as a mailbox (spec 095). */
export const ToolKind = z.enum(['mcp', 'api', 'mail']);
export type ToolKind = z.infer<typeof ToolKind>;

/** At most this many tools for one person, and this many actions kept for one tool. */
export const MAX_TOOLS = 30;
export const MAX_ACTIONS = 200;
export const MAX_INNER = 100;
/** What an answer may weigh: for whoever asked, then in the history. */
export const MAX_ANSWER = 24_000;
export const MAX_KEPT = 1_200;

/** Something a tool can do, as it says it. */
export interface FoundAction {
  name: string;
  title: string;
  description: string;
  /** A JSON schema of what it takes. */
  schema: Record<string, unknown>;
  /** It says it only reads: a hint, the person decides. */
  reads: boolean;
  /** Of Trame's own services (spec 093): millionths of a euro for one call… */
  price?: number;
  /** …or at most this, when only its end tells. */
  upTo?: number;
}
export interface ToolAction extends FoundAction {
  right: ToolRight;
  /** Values the person imposes on every call, whoever asks (a price limit, an account). */
  fixed: Record<string, string | number | boolean>;
  /** What it carries that the person let go for good (spec 083): those alone, by name. */
  inner?: string[];
}

/**
 * An action that carries others, as a catalogue has (spec 083): one name for reading and for acting. The
 * service itself says what the carried one is; Trame never takes the word of who asks.
 */
export interface Carrier {
  action: string;
  /** The name of the one carried in this call, and what to ask the service about it; null: unknown. */
  about(
    input: Record<string, unknown>,
  ): { name: string; ask: { action: string; input: Record<string, unknown> } } | null;
  /** From the service's answer: this very call only reads, and costs nothing. */
  reads(answer: string, input: Record<string, unknown>): boolean;
}

/** What opens a tool: sealed at rest, never sent to the console. */
export interface ToolSecrets {
  header?: string | undefined;
  key?: string | undefined;
  /** The sign-in, as the door keeps it. */
  signIn?: Record<string, unknown> | undefined;
}

/** A tool as the door needs it. */
export interface ToolLink {
  id: string;
  kind: ToolKind;
  address: string;
  auth: 'none' | 'key' | 'oauth';
  secrets: ToolSecrets;
  /** Keeps what a sign-in renewed. */
  save: (secrets: ToolSecrets) => Promise<void>;
}

/** The way out, written by an adapter. Every failure is a `ToolDoorError`-like with a `reason`. */
export interface ToolDoor {
  actions(link: ToolLink): Promise<FoundAction[]>;
  call(
    link: ToolLink,
    action: string,
    input: Record<string, unknown>,
  ): Promise<{ text: string; failed: boolean }>;
  /** Starts a sign-in: where to send the person, or null when nothing more is needed. */
  begin(link: ToolLink, state: string, also?: string[]): Promise<string | null>;
  finish(link: ToolLink, answer: URLSearchParams): Promise<void>;
  /** Opens another service of the same provider with the agreement `from` was given (spec 084). */
  share(from: ToolLink, to: ToolLink): Promise<void>;
  /** A living access to the provider itself, where the agreement was given to Trame (spec 110). */
  access?(link: ToolLink): Promise<{ token: string; expiresAt: number }>;
  /** Withdraws the agreement at the service itself, when it can be (spec 109). */
  end?(link: ToolLink): Promise<void>;
}

export type DoorReason =
  | 'address_refused'
  | 'unreachable'
  | 'sign_in'
  | 'refused'
  /** The service is not switched on where Trame is registered: its administrator's to do. */
  | 'service_off'
  /** An agreement was left out when signing in. */
  | 'not_allowed'
  | 'not_a_tool';
/** The reason a door gives, whatever threw. */
export function doorReason(error: unknown): DoorReason {
  const reason = (error as { reason?: unknown } | null)?.reason;
  return typeof reason === 'string' ? (reason as DoorReason) : 'unreachable';
}

/** What the service itself said, when the door gives it. */
export function doorWords(error: unknown): string | null {
  const words = (error as { words?: unknown } | null)?.words;
  return typeof words === 'string' && words ? words.slice(0, 400) : null;
}

/** A tool the console offers by name. */
export interface OfferedTool {
  id: string;
  name: string;
  address: string;
  auth: 'oauth' | 'key' | 'none';
  keyAt?: string;
  /** False when this installation lacks what this tool needs. */
  ready: boolean;
  /** The account it shares with others: those are connected by one agreement (spec 084). */
  account?: string;
  /** What it reaches, in a sentence. */
  covers?: string;
  carrier?: Carrier;
}

const name = z.string().trim().min(1).max(60);
export const NewTool = z
  .object({
    name,
    kind: ToolKind.default('mcp'),
    address: z.url({ protocol: /^(https?|imaps)$/ }).max(500),
    auth: z.enum(['none', 'key', 'oauth']),
    key: z.string().trim().min(1).max(4000).optional(),
    /** Where the key goes; `Authorization: Bearer` otherwise. */
    header: z
      .string()
      .regex(/^[A-Za-z0-9-]{1,60}$/)
      .optional(),
    preset: z.string().max(40).optional(),
    notes: z.string().trim().max(2000).default(''),
  })
  .refine((t) => (t.auth === 'key') === Boolean(t.key), { path: ['key'] })
  .refine((t) => t.kind === 'mcp' || t.auth !== 'oauth', { path: ['auth'] })
  .refine((t) => (t.kind === 'mail') === t.address.startsWith('imaps:'), { path: ['address'] });

export const ToolPatch = z.object({
  name: name.optional(),
  notes: z.string().trim().max(2000).optional(),
  paused: z.boolean().optional(),
  key: z.string().trim().min(1).max(4000).optional(),
  actions: z
    .record(
      z.string().max(200),
      z.object({
        right: ToolRight.optional(),
        fixed: z
          .record(z.string().max(100), z.union([z.string().max(500), z.number(), z.boolean()]))
          .optional(),
        /** Only to take back: a name is added by the person's « always » on a call. */
        inner: z.array(z.string().max(200)).max(MAX_INNER).optional(),
      }),
    )
    .optional(),
});

/** Several offered services of one account, connected together. */
export const Together = z.object({
  presets: z.array(z.string().min(1).max(40)).min(1).max(20),
  back: z.string().max(500).default('/'),
});

/** A call someone asks for: which tool (id or name), which action, with what. */
export const ToolCall = z.object({
  tool: z.string().min(1).max(200),
  action: z.string().min(1).max(200),
  input: z.record(z.string(), z.unknown()).default({}),
  why: z.string().trim().max(300).default(''),
});
export type ToolVia = 'console' | 'chat' | 'voice' | 'routine';

/** Actions as the tool says them now, with the rights the person had already given. */
export function withRights(found: FoundAction[], before: ToolAction[]): ToolAction[] {
  const known = new Map(before.map((a) => [a.name, a]));
  return found.slice(0, MAX_ACTIONS).map((a) => {
    const had = known.get(a.name);
    // An action that no longer says it only reads must be asked for again.
    const kept = had && !(had.reads && !a.reads && had.right === 'yes') ? had.right : undefined;
    return {
      ...a,
      right: kept ?? (a.reads ? 'yes' : 'ask'),
      fixed: had?.fixed ?? {},
      ...(had?.inner?.length ? { inner: had.inner } : {}),
    };
  });
}

/** Words of an answer, cut where it gets too long, and saying so. */
export const cut = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max)}\n… (${text.length - max} characters left out)`;

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** The actions closest to some words, the best first; all of them when no word is given. */
export function findActions<T extends { name: string; title: string; description: string }>(
  actions: T[],
  words: string,
): T[] {
  const wanted = fold(words)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
  if (!wanted.length) return actions;
  return actions
    .map((a) => {
      const label = fold(`${a.name} ${a.title}`);
      const body = fold(a.description);
      const score = wanted.reduce(
        (n, w) => n + (label.includes(w) ? 3 : body.includes(w) ? 1 : 0),
        0,
      );
      return { a, score };
    })
    .filter(({ score }) => score > 0)
    .sort((x, y) => y.score - x.score)
    .map(({ a }) => a);
}

/**
 * What a connected tool reaches, so that an AI thinks of it without hearing its name (spec 085): the words
 * it is offered with, else what its first actions say; the person's own notes always come with it.
 */
export function coversOf(
  tool: { address: string; notes: string; actions: Pick<ToolAction, 'name' | 'title' | 'right'>[] },
  offered: Pick<OfferedTool, 'address' | 'covers'>[],
): string {
  const known = offered.find((o) => o.address === tool.address)?.covers;
  const does = tool.actions
    .filter((a) => a.right !== 'no')
    .slice(0, 12)
    .map((a) => a.title || a.name)
    .join(', ');
  return [known ?? (does ? cut(does, 400) : ''), tool.notes].filter(Boolean).join('. ');
}

/** When to think of the connected tools: the same rule through every door. */
export const REACH =
  'What they ask may be out of Trame without them naming where: think of the connected tool that covers it, and look there at once. Nothing found in Trame is not an answer yet: what they receive, plan or keep elsewhere may hold it, so look there too before saying you found nothing or asking them for it. Never say you have no access to a site, an account or a network, nor send them there, before having looked in these tools, a catalogue’s own search included; then say what you tried. Their mail: manage {action:"mails"} first, which knows what still waits and what is already answered across their mailboxes; then the mailboxes themselves. Write with manage {action:"mail_send"}.';

/** How an AI reaches the tools of the person: the same two gestures through every door. */
export const TOOLS_TOOL = {
  name: 'tools',
  description:
    'Everything that can be done for the person, by Trame or an outside tool. With words alone: what can do it, ready or one step away. Without anything: the tools they connected and what each covers. With tool and words: its closest actions, with what each takes. With connect: shows them the card that connects one not there yet. Look here before use_tool, and before saying something cannot be done. Bringing in a list, a database or a folder they keep elsewhere, or keeping it up to date here, is not in this list: manage {action:"sources"}.',
  schema: {
    type: 'object',
    properties: {
      tool: { type: 'string', description: 'A tool’s name.' },
      words: {
        type: 'string',
        description:
          'What you want to do, two to four words, the gesture and not the subject (« search the internet », « send an e-mail »), in English whatever language they speak.',
      },
      connect: { type: 'string', description: 'A tool that is offered and not connected.' },
    },
  },
};
export const USE_TOOL = {
  name: 'use_tool',
  description:
    'Does one action of a connected tool. Some go at once, others wait for the person’s word on their screen: then say what it would do and stop there.',
  schema: {
    type: 'object',
    properties: {
      tool: { type: 'string' },
      action: { type: 'string', description: 'The exact name of the action.' },
      input: { type: 'object' },
      why: {
        type: 'string',
        description:
          'What this does for them, in their language, three to eight words starting with a verb (« cherche des offres d’emploi »): it shows beside the tool’s name while it works.',
      },
    },
    required: ['tool', 'action', 'input', 'why'],
  },
};
