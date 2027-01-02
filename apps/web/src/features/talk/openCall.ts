import type { Dispatch, RefObject, SetStateAction } from 'react';

import { type Side, openVoice } from '@trame/adapter-voice/browser';

import { call, ApiError, giveFile } from '@/shared/data/api.ts';
import type { GivenFile } from '@/shared/data/shapes.ts';

import {
  NOTHING,
  type Recap,
  type Call,
  inMind,
  wordsAlone,
  type TalkState,
  type Shown,
  heard,
  wrote,
  wordsOf,
} from '@/shared/data/talk.ts';
import {
  type Line,
  SETTLES,
  IDLE_SEEING_MS,
  IDLE_MS,
  sideOf,
  photoFile,
  CLOSED,
  readIn,
  FRESH_MS,
} from './carried.ts';

/** What a call needs of the conversation it is held in. */
export interface CallHands {
  space: string;
  refresh: () => unknown;
  on: string;
  state: TalkState;
  setState: Dispatch<SetStateAction<TalkState>>;
  setRecap: Dispatch<SetStateAction<Recap | null>>;
  setSpoken: Dispatch<SetStateAction<Call | null>>;
  line: RefObject<Line | null>;
  /** The side the camera looks at, and which of several cameras. */
  side: RefObject<Side | null>;
  which: RefObject<string | undefined>;
  previews: RefObject<Map<string, string>>;
  /** The conversation as it is when the call acts. */
  sight: RefObject<TalkState>;
  restart: RefObject<((video?: boolean) => Promise<void>) | null>;
  readAbout: () => unknown;
  see: (want: Side | null, camera?: string) => Promise<void>;
  quiet: () => void;
}

/** Opens the microphone and the line; every word and gesture lands in the same conversation. */
export async function openCall(video: boolean, hands: CallHands): Promise<void> {
  const {
    space,
    refresh,
    on,
    state,
    setState,
    setRecap,
    setSpoken,
    line,
    side,
    which,
    previews,
    sight,
    restart,
    readAbout,
    see,
    quiet,
  } = hands;
  if (line.current) return;
  quiet();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const post = <T>(path: string, body: unknown) =>
    call<T>('POST', `/v1/spaces/${space}/talk/${path}`, body);
  let talkId = state.id;
  let kept: TalkState = NOTHING;
  let active = Date.now();
  let ended = false;
  const done = new Map<string, Shown>();
  const since = Date.now();
  const flush = (end = false) => {
    const said = kept.said.filter((s) => s.text.trim() || s.shown.length);
    const spent = mine.session?.spent() ?? { heard: 0, spoken: 0 };
    kept = NOTHING;
    if (!talkId || (!end && !said.length && spent.heard + spent.spoken < 1)) return;
    const id = talkId;
    // It may be the last word before the page goes: the browser still delivers it.
    void fetch(`/v1/me/talks/${id}/heard`, {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ said, ...spent, ...(end ? { end } : {}) }),
    })
      .then((r) =>
        r.ok
          ? (r.json() as Promise<{ over: string | null; title?: string }>)
          : { over: null, title: undefined },
      )
      .then(({ over, title }) => {
        if (over) mine.end(over);
        if (title) setState((s) => (s.id === id ? { ...s, title } : s));
      })
      .catch(() => undefined);
  };
  const mine: Line = {
    session: null,
    hear: (who, add) => {
      active = Date.now();
      if (add.shown && add.shown.kind !== 'visual' && who === 'trame')
        done.set(add.shown.id, add.shown);
      kept = heard(kept, who, { ...add, spoken: true });
      setState((s) => heard(s, who, { ...add, spoken: true }));
    },
    write: (text, shown) => {
      active = Date.now();
      for (const s of shown) if (s.kind !== 'visual' && s.kind !== 'used') done.set(s.id, s);
      kept = wrote(kept, text, shown);
      setState((s) => wrote(s, text, shown));
    },
    end: (why) => {
      if (ended) return;
      ended = true;
      clearInterval(watch);
      flush(true);
      mine.session?.close();
      if (mine.session)
        setRecap({ seconds: (Date.now() - since) / 1000, done: [...done.values()] });
      line.current = null;
      side.current = null;
      setSpoken(null);
      setState((s) => ({ ...s, work: null, error: why ?? null }));
      void readAbout();
    },
  };
  const watch = setInterval(() => {
    if (Date.now() - active > (side.current ? IDLE_SEEING_MS : IDLE_MS)) mine.end('voice_idle');
  }, 5000);
  line.current = mine;
  setState((s) => ({ ...s, error: null, work: null }));
  setRecap(null);
  const from = sight.current.said.length;
  setSpoken({
    state: 'opening',
    since,
    from,
    muted: false,
    eyes: video || side.current ? 'opening' : null,
    first: sideOf('auto'),
    who: () => null,
    level: () => 0,
  });
  let first = sideOf('auto');
  let services: { name: string; preset: string | null }[] = [];
  const ticket = post<{
    talk: string;
    title: string;
    addresses: string[];
    services: { name: string; preset: string | null }[];
    camera: 'auto' | Side;
  }>('call', {
    on,
    timeZone,
    ...(state.id ? { talk: state.id } : {}),
  }).then((r) => {
    talkId = r.talk;
    ({ services } = r);
    first = sideOf(r.camera);
    if (!ended) setState((s) => ({ ...s, id: r.talk, title: r.title }));
    return r;
  });
  let working = 0;
  let photo: { at: number; got: GivenFile } | null = null;
  /** What the camera shows now, kept in the conversation; null when it is closed. */
  const shoot = async () => {
    const picture = await mine.session?.photo();
    if (!picture) return null;
    const file = photoFile(picture);
    const got = await giveFile(space, file);
    previews.current.set(got.id, URL.createObjectURL(file));
    mine.hear('person', { shown: { kind: 'file', ...got } });
    photo = { at: Date.now(), got };
    return got;
  };
  // What they look at, for the quiet half: it is asked for work without having seen it.
  const seen = () => inMind(sight.current);
  try {
    const session = await openVoice(ticket, {
      heard: (who, text) => mine.hear(who, { text }),
      turn: () => flush(),
      tool: async ({ name, args }) => {
        active = Date.now();
        working++;
        const asked = ['tools', 'use_tool'].includes(name) && args.tool;
        const service = asked
          ? {
              name: String(args.tool),
              preset: null,
              ...services.find((s) => s.name.toLowerCase() === String(args.tool).toLowerCase()),
              does: typeof args.why === 'string' ? args.why : '',
            }
          : null;
        setState((s) => ({ ...s, work: name, service }));
        try {
          if (name === 'take_photo') {
            const got = await shoot();
            if (!got) return CLOSED;
            return `The photo is taken: file id ${got.id}. ${readIn(got)}`;
          }
          // The written half has no eyes: it gets the photo just taken, or one taken now.
          let given = args;
          if (name === 'delegate' && args.seen === true) {
            const got = photo && Date.now() - photo.at < FRESH_MS ? photo.got : await shoot();
            if (!got) return CLOSED;
            given = {
              ...args,
              work: `${String(args.work)}\n[Their camera: the photo « ${got.name} », file id ${got.id}. ${readIn(got)}]`,
            };
          }
          const done = await post<{ text: string; shown: Shown[]; written?: string }>('do', {
            name,
            args: given,
            timeZone,
            ...((name === 'delegate' || name === 'keep_file') && seen() ? { drawing: seen() } : {}),
            // The written half did not hear the call: it is told what was just said.
            ...(name === 'delegate'
              ? {
                  ...(talkId ? { talk: talkId } : {}),
                  said: sight.current.said
                    .slice(-16)
                    .map((s) => ({ who: s.who, text: wordsAlone(wordsOf(s)).slice(0, 4000) })),
                }
              : {}),
          });
          if (done.written === undefined)
            for (const shown of done.shown) mine.hear('trame', { shown });
          else mine.write(done.written, done.shown);
          if (SETTLES.has(name) || done.shown.some((s) => s.kind !== 'visual' && s.kind !== 'used'))
            void refresh();
          return done.text;
        } catch (error) {
          if (error instanceof ApiError && /^(assistant_day_spent|own_ai_)/.test(error.code))
            mine.end(error.code);
          return 'It failed: say so.';
        } finally {
          working--;
          if (!working && !ended) setState((s) => ({ ...s, work: null, service: null }));
        }
      },
      blind: () => {
        side.current = null;
        setSpoken((c) => c && { ...c, eyes: null });
        setState((s) => ({ ...s, error: 'camera_gone' }));
      },
      ended: (why) => {
        // A ticket lives half an hour: past it, the conversation goes on with another.
        // Cut by the voice's ceiling, it goes on with the spare voice.
        const lasted = Date.now() - since;
        const again = why === 'lost' ? lasted > 25 * 60_000 : why === 'full' && lasted > 20_000;
        const looked = side.current;
        mine.end(
          again
            ? undefined
            : why === 'microphone'
              ? why
              : why === 'full'
                ? 'voice_full'
                : 'voice_lost',
        );
        if (!again) return;
        side.current = looked;
        void restart.current?.();
      },
    });
    if (ended) {
      session.close();
      return;
    }
    mine.session = session;
    setSpoken({
      state: 'on',
      since,
      from,
      muted: false,
      eyes: null,
      first,
      who: session.who,
      level: session.level,
    });
    if (side.current) void see(side.current, which.current);
    else if (video) void see(first);
  } catch (error) {
    mine.end(
      error instanceof ApiError
        ? error.code
        : error instanceof Error && error.message === 'microphone'
          ? 'microphone'
          : error instanceof Error && error.message === 'full'
            ? 'voice_full'
            : 'voice_failed',
    );
  }
}
