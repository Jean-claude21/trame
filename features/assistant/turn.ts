import { COMPUTE } from './computing.ts';
import { WORK } from './work-tool.ts';
import { type Database, type Vault, AppError } from '@trame/platform';
import { type FileDocument, type FileFormat, Visual } from '@trame/contracts';
import { TOLD } from '@trame/render';
import type { Account } from '@trame/accounts';
import { listSpaces } from '@trame/spaces';
import { listHabits, readStructure } from '@trame/structure';
import { listMeanings, meaningLines } from '@trame/understanding';
import type { Readers } from '@trame/files';
import {
  type ConnectorDeps,
  TOOLS as TRAME_TOOLS,
  habitLines,
  INSTRUCTIONS,
} from '@trame/connector';
import {
  type Tools,
  type ToolVia,
  TOOLS_TOOL,
  USE_TOOL,
  serviceNamed,
  reachOf,
  REACH,
} from '@trame/tools';
import type { Craft } from './checking.ts';
import { noticedLines, takeNoticed } from '@trame/skills';
import { KEEP, DRAW, BROWSE, LOOK, SEARCH, PHOTO, DELEGATE } from './domain-tools.ts';
import type {
  Brain,
  OwnMaker,
  Voice,
  Ear,
  Mouth,
  BrowserWait,
  ToolDef,
  Shown,
  Service,
} from './domain.ts';
import { instructionsFor } from './domain-words.ts';

export interface AssistantDeps {
  db: Database;
  brain: Brain | null;
  /** The strong one, for what is hard; left out: the same does all. */
  strong?: Brain | null;
  /** The AIs a person may bring their own key of (spec 089). */
  own?: { vault: Vault; makers: OwnMaker[] } | null;
  voice: Voice | null;
  /** Writes out a recorded message. */
  ear?: Ear | null;
  /** Says an answer aloud. */
  mouth?: Mouth | null;
  connector: ConnectorDeps;
  tools: Tools;
  /** Reads the words of a given file. */
  readers?: Readers;
  /** Writes a document as a file. */
  office?: (
    d: FileDocument,
    format: FileFormat,
    style: { french: boolean },
  ) => Promise<{ bytes: Uint8Array; mime: string }>;
  /** A picture at an outside address, or null when there is none. */
  picture?: (address: string) => Promise<{ bytes: Uint8Array; mime: string } | null>;
  /** Each gesture and its answer, to follow the AI on a developer’s machine. */
  onTool?: (name: string, args: Record<string, unknown>, answer: string) => void;
  onError?: ((error: unknown) => void) | undefined;
  /** Starts a work in steps (spec 103); none when nothing runs them. */
  works?: {
    start: (
      account: Account,
      spaceId: string,
      input: unknown,
      talk?: string,
    ) => Promise<{ id: string; name: string; steps: { name: string }[] }>;
  };
  /** The person's own browser (spec 109); left out: nothing holds one. */
  browse?: (
    account: Account,
    input: unknown,
    who: { by: string; alone: boolean },
  ) => Promise<{
    text: string;
    seen: { at: string; title: string; wait: BrowserWait | null } | null;
  }>;
  /** The answer is over; `waits`: its page is left open for the person's own hand. */
  letGo?: (account: Account, by: string, waits: boolean) => Promise<void>;
  /** The person's own computer (spec 113); left out: nothing runs a program. */
  computer?: {
    run: (
      account: Account,
      input: unknown,
      where: {
        spaceId: string;
        talk?: string | undefined;
        work?: string;
        patienceMs?: number;
        started?: (id: string) => void;
      },
    ) => Promise<{ run: { id: string; state: string } | null; text: string }>;
    /** A file one of their runs made. */
    file: (
      account: Account,
      id: string,
    ) => Promise<{ name: string; mime: string; bytes: Uint8Array } | null>;
  };
  /** Told of each refusal by its kind alone, to find a cause later: never a value, a name or a word. */
  onRefused?: (refusal: {
    via: ToolVia;
    tool: string;
    code: string;
    kind?: string;
    at?: string;
  }) => void;
  /** How many seconds of calls the person may have this month; null when nothing caps them. */
  callSeconds?: (accountId: string, used: number) => Promise<number | null>;
  /** Told of each stretch of a call, with what the month had before it. */
  callSpent?: (accountId: string, before: number, seconds: number) => Promise<void>;
  /** What one person may use in a day, in millionths of a dollar. */
  dailyLimit: number;
}

/** Work that only looks: which tools it may read, and the one gesture that hands over what it found. */
export interface Looks {
  among: string[];
  own: { def: ToolDef; run: (args: Record<string, unknown>) => Promise<string> };
}

/** Everything one turn needs to know about where it happens. */
export interface Turn {
  account: Account;
  space: { id: string; name: string };
  via: ToolVia;
  timeZone: string;
  /** The message being answered; a call has none. */
  id?: string;
  /** The conversation it is in: what is started there is told there. */
  talk?: string;
  /** The step of a work it is made for. */
  unit?: string;
  /** The drawings one may take up again, by id. */
  drawn?: (id: string) => Visual | undefined;
  /** What this conversation already shows, the last first; `now` in the answer being made. */
  earlier?: () => { id: string; visual: Visual; now?: boolean }[];
  /** The person's own words in this conversation. */
  said?: string;
  /** The last words of a call, for the written half that did not hear them. */
  heard?: { who: 'person' | 'trame'; text: string }[];
  /** The files given in this conversation. */
  given?: Set<string>;
  /** The skill followed and what was read, shared by all that makes one answer (spec 108). */
  craft?: Craft;
  /** Only looks (spec 083): whatever the person allowed, nothing is written, sent or changed. */
  looks?: Looks;
  /** Shows at once what takes long, before it has ended. */
  show?: (shown: Shown) => void;
}

export const TRAME: ToolDef[] = TRAME_TOOLS.map((t) => ({
  name: t.name,
  description: t.description,
  schema: t.inputSchema as Record<string, unknown>,
}));
/** Alone, Trame writes entries and uses the tools; it never reshapes, reschedules or decides. */
const NOT_ALONE = new Set([
  'shape',
  'schedule',
  'decide',
  'upload',
  'draw',
  'habit',
  'confirm',
  KEEP.name,
  WORK.name,
]);
/**
 * Aloud, what is long to describe and what is shown is delegated: the voice stays quick, and the screen
 * gets the very answer the chat would give (spec 082).
 */
export const NOT_ALOUD = new Set(['shape', 'upload', 'skill', DRAW.name, WORK.name, BROWSE.name, COMPUTE.name]); // prettier-ignore

export function toolsFor(mode: 'text' | 'voice' | 'alone'): ToolDef[] {
  const all = [
    ...TRAME,
    DRAW,
    TOOLS_TOOL as ToolDef,
    USE_TOOL as ToolDef,
    LOOK,
    SEARCH,
    KEEP,
    WORK,
    BROWSE,
    COMPUTE,
  ];
  if (mode === 'voice') return [...all.filter((t) => !NOT_ALOUD.has(t.name)), PHOTO, DELEGATE];
  return mode === 'alone' ? all.filter((t) => !NOT_ALONE.has(t.name)) : all;
}

export const KNOWN = new Set([...toolsFor('text'), DELEGATE].map((t) => t.name));

/** What reads, and nothing else. */
export const LOOKING = new Set([
  'find',
  'show',
  'skill',
  'manage',
  'tools',
  'use_tool',
  'look',
  'search_web',
]);

export async function spaceFor(db: Database, account: Account, id: string) {
  const space = (await listSpaces(db, account)).find((s) => s.id === id);
  if (!space) throw new AppError('space_not_found', 404);
  return { id: space.id, name: space.name };
}

/** Their own calendar, named by the console as it names it everywhere. */
export const CALENDAR: Service = { name: '', preset: 'calendar', does: '' };

/** The service a gesture asks, as the person sees it while it works. */
export async function atWork(
  db: Database,
  account: Account,
  args: Record<string, unknown>,
): Promise<Service> {
  const named = String(args.tool ?? '');
  const does = typeof args.why === 'string' ? args.why.trim().slice(0, 120) : '';
  return { name: named, preset: null, ...(await serviceNamed(db, account, named)), does };
}
/** What came of it, apart from which services and skills worked. */
export const results = (shown: Shown[]) =>
  shown.filter((s) => s.kind !== 'used' && s.kind !== 'followed');

/** The words every turn starts with. */
export async function instructionsOf(
  deps: AssistantDeps,
  turn: Turn,
  mode: 'text' | 'voice' | 'alone',
  on = '',
  watches = false,
): Promise<string> {
  const tools = await reachOf(deps.db, turn.account, deps.tools.offered, turn.looks?.among);
  let now: string;
  try {
    now = new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: turn.timeZone,
    }).format(new Date());
  } catch {
    now = new Date().toISOString();
  }
  const habits = habitLines(await listHabits(deps.db, turn.account, turn.space.id));
  // A call is given the whole map with it; here it stands alone.
  const meanings = mode === 'voice' ? [] : await listMeanings(deps.db, turn.account, turn.space.id);
  const names = meanings.length
    ? (await readStructure(deps.db, turn.account, turn.space.id)).types
    : [];
  // Brought up in the chat alone, where it can be answered.
  const noticed =
    mode === 'text' && turn.via === 'chat' && !turn.looks
      ? noticedLines(await takeNoticed(deps.db, turn.account, turn.space.id))
      : [];
  const meant = meaningLines(meanings, (id) => names.find((t) => t.id === id)?.name);
  return instructionsFor({
    base: [INSTRUCTIONS, ...habits, ...meant, ...noticed].join('\n'),
    mode,
    name: turn.account.name ?? turn.account.email,
    locale: turn.account.locale,
    now,
    timeZone: turn.timeZone,
    space: turn.space,
    on,
    watches,
    tools,
    reach: REACH,
    browses: Boolean(deps.browse) && mode !== 'voice',
    formats: TOLD,
  });
}

/** A drawing redone under the same name is kept once, as it ended. */
export function latest(shown: Shown[]): Shown[] {
  return shown.filter((s, i) =>
    // A program that failed then was put right is one work: its last try is shown.
    s.kind === 'computer'
      ? !shown
          .slice(i + 1)
          .some((later) => later.kind === 'computer' && (s.failed || later.id === s.id))
      : (s.kind !== 'visual' && s.kind !== 'browser') ||
        !shown.slice(i + 1).some((later) => later.kind === s.kind && later.id === s.id),
  );
}
