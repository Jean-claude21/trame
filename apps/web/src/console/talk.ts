import { createContext, useContext } from 'react';
import type { Visual } from '@trame/contracts';
import { picturesIn } from '@trame/render';

/** What was shown or done beside the words (spec 049). */
export type Shown =
  | { kind: 'visual'; id: string; visual: Visual }
  | { kind: 'change'; id: string; state: 'applied' | 'proposed' }
  | { kind: 'call'; id: string }
  /** The pages an answer comes from (spec 071). */
  | { kind: 'sources'; id: string; pages: { url: string; title: string }[] }
  | ({ kind: 'file' } & GivenFile);
/** A file given in the conversation: what was read in it (spec 055). */
export interface GivenFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  text: string;
}
/** A file on its way: read by Trame before it is sent. */
export interface Giving {
  key: string;
  name: string;
  file?: GivenFile;
  error?: string;
}
export interface Said {
  who: 'person' | 'trame';
  text: string;
  shown: Shown[];
  spoken?: boolean;
  /** Stopped or cut before its end. */
  cut?: boolean;
}
export type TalkEvent =
  | { type: 'talk'; id: string; title: string }
  | { type: 'text'; delta: string }
  | { type: 'step' }
  | { type: 'work'; tool: string }
  | { type: 'mended'; from: string; to: string }
  | { type: 'shown'; shown: Shown }
  | { type: 'end' }
  | { type: 'error'; code: string };

export interface TalkState {
  id: string | null;
  /** Its name; empty until it has one. */
  title: string;
  said: Said[];
  /** What Trame is doing now: null when it waits, '' when it thinks, else the tool it uses. */
  work: string | null;
  /** The drawing opened large; aloud, the last one opens by itself. */
  on: string | null;
  /** The drawing the next words are about: the one a part was touched in. */
  about: string | null;
  error: string | null;
}
export const NOTHING: TalkState = {
  id: null,
  title: '',
  said: [],
  work: null,
  on: null,
  about: null,
  error: null,
};

type Drawn = Extract<Shown, { kind: 'visual' }>;
/** The pictures an answer draws in its own words, as drawings one can open and touch. */
const written = (text: string): Drawn[] =>
  picturesIn(text).map((p) => ({
    kind: 'visual',
    id: p.id,
    visual: { kind: 'document', title: '', body: p.body },
  }));

/** The drawings of a conversation, once each, as they ended. */
export function drawings(said: Said[]): Drawn[] {
  const all = new Map<string, Drawn>();
  for (const s of said.flatMap((x) => [...x.shown, ...(x.who === 'trame' ? written(x.text) : [])]))
    if (s.kind === 'visual') all.set(s.id, s);
  return [...all.values()];
}

/** What the last answer drew, last: what « it » means when nothing else is said. */
export const lastDrawn = (said: Said[]) => {
  const last = said.filter((s) => s.who === 'trame').at(-1);
  return last ? drawings([last]).at(-1) : undefined;
};
/** The drawing the person has in mind: touched, opened, else the one just made. */
export const inMind = (s: TalkState) =>
  drawings(s.said).find((d) => d.id === (s.about ?? s.on)) ?? lastDrawn(s.said);

/** One more thing said or shown, added to the last words of whoever speaks. */
export function heard(
  state: TalkState,
  who: Said['who'],
  add: { text?: string; shown?: Shown; spoken?: boolean },
): TalkState {
  const last = state.said.at(-1);
  const said = last?.who === who ? state.said.slice(0, -1) : state.said;
  const now: Said =
    last?.who === who
      ? last
      : { who, text: '', shown: [], ...(add.spoken ? { spoken: true } : {}) };
  const shown = add.shown
    ? [...now.shown.filter((s) => s.kind !== add.shown!.kind || s.id !== add.shown!.id), add.shown]
    : now.shown;
  // Two spoken sentences may come glued: « …structure.D'abord ».
  const glued = add.spoken && /[.!?…]$/.test(now.text) && /^\p{L}/u.test(add.text ?? '');
  return {
    ...state,
    said: [...said, { ...now, text: `${now.text}${glued ? ' ' : ''}${add.text ?? ''}`, shown }],
    on: add.spoken && add.shown?.kind === 'visual' ? add.shown.id : state.on,
  };
}

/** What an event of the answer changes on screen. */
export function told(state: TalkState, event: TalkEvent): TalkState {
  switch (event.type) {
    case 'talk':
      return { ...state, id: event.id, title: event.title };
    case 'text':
      return heard({ ...state, work: '' }, 'trame', { text: event.delta });
    case 'step': {
      const last = state.said.at(-1);
      return last?.who === 'trame' && last.text
        ? { ...heard(state, 'trame', { text: '\n\n' }), work: '' }
        : state;
    }
    case 'work':
      return { ...state, work: event.tool };
    case 'mended':
      return {
        ...state,
        said: state.said.map((s) => ({ ...s, text: s.text.replace(event.from, () => event.to) })),
      };
    case 'shown':
      return { ...heard(state, 'trame', { shown: event.shown }), work: '' };
    case 'end':
      return { ...state, work: null };
    case 'error':
      return { ...state, work: null, error: event.code };
  }
}

/** Reads the answer as it comes. */
export async function listen(response: Response, tell: (event: TalkEvent) => void): Promise<void> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    rest += decoder.decode(value, { stream: true });
    const parts = rest.split('\n\n');
    rest = parts.pop() ?? '';
    for (const part of parts) {
      const data = part
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5))
        .join('');
      if (data) tell(JSON.parse(data) as TalkEvent);
    }
  }
}

/** A conversation in the list (spec 073). */
export interface TalkRow {
  id: string;
  title: string;
  updatedAt: string;
  createdAt: string;
  unread: boolean;
  callSeconds: number;
  found?: string;
}

export interface After {
  kind: 'call' | 'change';
  id: string;
}
/** The spoken conversation, when there is one (spec 051). */
export interface Call {
  state: 'opening' | 'on';
  since: number;
  muted: boolean;
  who: () => 'person' | 'trame' | null;
  level: () => number;
}
/** The month's calls, in seconds; `allowed` is null when nothing caps them. */
export interface Calls {
  seconds: number;
  allowed: number | null;
}
/** A call that ended: how long it lasted, and what was done or waits because of it. */
export interface Recap {
  seconds: number;
  done: Shown[];
}
export const secondsLeft = (calls: Calls) =>
  calls.allowed === null ? null : Math.max(0, calls.allowed - calls.seconds);

export interface Talk extends TalkState {
  /** Whether one can speak here. */
  voice: boolean;
  call: Call | null;
  calls: Calls;
  recap: Recap | null;
  closeRecap: () => void;
  startCall: () => Promise<void>;
  hangUp: () => void;
  mute: (muted: boolean) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Whether the installation has an AI: undefined until known. */
  available: boolean | undefined;
  used: number;
  /** Files waiting beside the words, and how they come and go. */
  giving: Giving[];
  give: (files: File[]) => void;
  ungive: (key: string) => void;
  /** The picture of a file given since the page opened, by its id. */
  preview: (id: string) => string | undefined;
  send: (text: string) => Promise<boolean>;
  /** After the person accepted what waited: Trame reads how it ended and goes on. */
  follow: (after: After, text?: string) => Promise<boolean>;
  stop: () => void;
  look: (id: string | null) => void;
  /** Says which drawing the next words are about. */
  mind: (id: string | null) => void;
  /** Words put in the field for the person to finish. */
  draft: { text: string } | null;
  write: (text: string) => void;
  start: () => void;
  load: (id: string) => Promise<void>;
  /** The person's own name for a conversation. */
  rename: (id: string, title: string) => Promise<void>;
  forget: (id: string) => Promise<void>;
}
export const TalkContext = createContext<Talk | null>(null);
export function useTalk(): Talk {
  const value = useContext(TalkContext);
  if (!value) throw new Error('useTalk outside the console');
  return value;
}
