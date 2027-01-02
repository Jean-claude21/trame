import type { Eyes, Side } from '@trame/adapter-voice/browser';
import { createContext, useContext } from 'react';
import { figuresOf, type Visual } from '@trame/contracts';
import { picturesIn, placedOnce, unplaced, unsaid, unwritten } from '@trame/render';

/** What was shown or done beside the words (spec 049). */
export type Shown =
  | { kind: 'visual'; id: string; visual: Visual }
  | { kind: 'change'; id: string; state: 'applied' | 'proposed' }
  | { kind: 'call'; id: string }
  /** A service to connect, to go on (spec 102). */
  | { kind: 'connect'; id: string; name: string }
  | { kind: 'work'; id: string }
  /** A program on the person's computer (spec 113). */
  | { kind: 'computer'; id: string; failed: boolean }
  /** Trame in the person's browser, and what it waits for there (spec 109). */
  | {
      kind: 'browser';
      id: string;
      at: string;
      title: string;
      wait: 'hand' | 'secret' | 'final' | 'asked' | null;
    }
  /** The pages an answer comes from (spec 071). */
  | { kind: 'sources'; id: string; pages: { url: string; title: string }[] }
  /** A service that worked for this answer (spec 085). */
  | ({ kind: 'used'; id: string } & Service)
  /** The skill an answer followed, and the person's word on it (spec 108). */
  | {
      kind: 'followed';
      id: string;
      skill: string;
      name: string;
      faults: string[];
      state?: 'given' | 'accepted' | 'corrected';
    }
  | ({ kind: 'file' } & GivenFile);
/** A connected service at work: its name, which one it is, what it does. */
export interface Service {
  name: string;
  preset: string | null;
  does: string;
}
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
  /** Said aloud; an answer shown in the middle of a call is not. */
  spoken?: boolean;
  /** Stopped or cut before its end. */
  cut?: boolean;
}
export type TalkEvent =
  | { type: 'talk'; id: string; title: string }
  | { type: 'text'; delta: string }
  | { type: 'step' }
  | { type: 'work'; tool: string; service?: Service }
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
  /** The connected service that does it, when it is one. */
  service: Service | null;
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
  service: null,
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
  // The few words said over what stands on the screen do not take it away.
  const last = said.filter((s) => s.who === 'trame' && !(s.spoken && !drawings([s]).length)).at(-1);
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
  const goesOn = last?.who === who && Boolean(last.spoken) === Boolean(add.spoken);
  const said = goesOn ? state.said.slice(0, -1) : state.said;
  const now: Said = goesOn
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

/** An answer shown whole in the middle of a call (spec 082): it is read, the voice only says its point. */
export const wrote = (state: TalkState, text: string, shown: Shown[]): TalkState => ({
  ...state,
  said: [...state.said, { who: 'trame', text, shown, spoken: false }],
  on: null,
});
/** What a call has on the screen: its last written answer. */
export const paperOf = (said: Said[], call: Call | null) =>
  call
    ? said
        .slice(call.from)
        .filter((s) => s.who === 'trame' && !s.spoken)
        .at(-1)
    : undefined;

/** The words of a turn as they are shown. */
export const wordsOf = (s: Said) =>
  s.who === 'trame' && s.spoken ? unsaid(s.text.trim()) : placedOnce(unwritten(s.text.trim()));
/** An answer's words alone: what one takes away, and what tells which one is being said. */
export const wordsAlone = (text: string) => unplaced(placedOnce(text.trim()));

/** Whether the same figures are drawn again further down: a drawing stands where it was last made. */
export const movedOn = (said: Said[], at: number, drawn: Drawn) => {
  const figures = figuresOf(drawn.visual);
  return (
    figures !== null &&
    said
      .slice(at + 1)
      .some((s) =>
        s.shown.some(
          (x) => x.kind === 'visual' && x.id === drawn.id && figuresOf(x.visual) === figures,
        ),
      )
  );
};

/** What an event of the answer changes on screen. */
export function told(state: TalkState, event: TalkEvent): TalkState {
  switch (event.type) {
    case 'talk':
      return { ...state, id: event.id, title: event.title };
    case 'text':
      return heard({ ...state, work: '', service: null }, 'trame', { text: event.delta });
    case 'step': {
      const last = state.said.at(-1);
      return last?.who === 'trame' && last.text
        ? { ...heard(state, 'trame', { text: '\n\n' }), work: '', service: null }
        : state;
    }
    case 'work':
      return { ...state, work: event.tool, service: event.service ?? null };
    case 'mended':
      return {
        ...state,
        said: state.said.map((s) => ({ ...s, text: s.text.replace(event.from, () => event.to) })),
      };
    case 'shown':
      return { ...heard(state, 'trame', { shown: event.shown }), work: '', service: null };
    case 'end':
      return { ...state, work: null, service: null };
    case 'error':
      return { ...state, work: null, service: null, error: event.code };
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
  kind: 'call' | 'change' | 'connect' | 'browser';
  id: string;
}
/** The spoken conversation, when there is one (spec 051). */
export interface Call {
  state: 'opening' | 'on';
  since: number;
  /** How much was said before it. */
  from: number;
  muted: boolean;
  /** The open camera, with its picture; `opening` while the browser asks. */
  eyes: Eyes | 'opening' | null;
  /** The side it opens with, as they chose. */
  first: Side;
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

/** A message being recorded, then written out (spec 082); `failed` keeps it, to try again. */
export interface Recording {
  state: 'opening' | 'on' | 'reading' | 'failed';
  since: number;
  level: () => number;
}
/** The longest message one records. */
export const NOTE_SECONDS = 300;

export interface Talk extends TalkState {
  /** Whether one can send recorded messages and listen to an answer. */
  notes: boolean;
  note: Recording | null;
  startNote: () => Promise<void>;
  sendNote: () => Promise<void>;
  dropNote: () => void;
  /** The answer being said, by its words alone. */
  saying: { words: string; state: 'opening' | 'on' } | null;
  sayAloud: (words: string, voice?: string) => void;
  hush: () => void;
  /** Whether one can speak here. */
  voice: boolean;
  call: Call | null;
  calls: Calls;
  recap: Recap | null;
  closeRecap: () => void;
  /** With `video`, the camera opens with it. */
  startCall: (video?: boolean) => Promise<void>;
  hangUp: () => void;
  mute: (muted: boolean) => void;
  /** Opens the camera of the call on one side, or closes it. */
  see: (side: Side | null, camera?: string) => void;
  /** The lamp and the zoom of that camera; false when it does not follow. */
  tune: (how: { light?: boolean; zoom?: number }) => Promise<boolean>;
  /** Gives what the camera sees now. */
  snap: () => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Whether the installation has an AI: undefined until known. */
  available: boolean | undefined;
  used: number;
  /** What is used is the person's own AI, within the limit they set. */
  own: boolean;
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
