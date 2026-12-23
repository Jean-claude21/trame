import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { ApiError, call } from './api.ts';
import { useConsole } from './context.tsx';
import {
  drawings,
  listen,
  NOTHING,
  TalkContext,
  told,
  type After,
  type Said,
  type Talk,
} from './talk.ts';

/** What the person has on screen, in words for Trame: « this » means it. */
function useOnScreen(): string {
  const { structure, files } = useConsole();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  const [, , , place = '', id = ''] = pathname.split('/');
  const { e, f, v } = search as { e?: string; f?: string; v?: string };
  const app = place === 'app' ? structure.apps.find((a) => a.id === id) : null;
  const type = place === 'c' ? structure.types.find((t) => t.id === id) : null;
  const view = v ? structure.views.find((x) => x.id === v) : null;
  const file = f ? files.find((x) => x.id === f) : null;
  return [
    app ? `the app ${app.name} (${app.id})` : null,
    type ? `the collection ${type.name} (${type.id})` : null,
    !app && !type && place !== 'talk' ? `the ${place || 'home'} page` : null,
    view ? `the view ${view.name} (${view.id})` : null,
    e ? `the open entry ${e}` : null,
    file ? `the open file ${file.name} (${file.id})` : null,
  ]
    .filter(Boolean)
    .join(', ')
    .slice(0, 300);
}

/** The conversation with Trame, kept while the person goes from screen to screen (spec 049). */
export function TalkProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { space, refresh } = useConsole();
  const [state, setState] = useState(NOTHING);
  const [open, setOpen] = useState(false);
  const [about, setAbout] = useState<{ available: boolean; used: number }>();
  const on = useOnScreen();
  const running = useRef<AbortController | null>(null);

  const readAbout = useCallback(
    () =>
      call<{ available: boolean; used: number }>('GET', '/v1/me/assistant')
        .then(setAbout)
        .catch(() => undefined),
    [],
  );
  useEffect(() => void readAbout(), [readAbout]);
  // Another space, another conversation.
  useEffect(() => {
    running.current?.abort();
    setState(NOTHING);
  }, [space.id]);

  const talk = useMemo<Talk>(() => {
    const stop = () => running.current?.abort();
    const ask = async (what: { text: string } | { after: After }) => {
      if (running.current) return false;
      const mine = new AbortController();
      running.current = mine;
      setState((s) => ({
        ...s,
        error: null,
        work: '',
        said: 'text' in what ? [...s.said, { who: 'person', text: what.text, shown: [] }] : s.said,
      }));
      let changed = false;
      let failed = false;
      try {
        const response = await fetch(`/v1/spaces/${space.id}/talk`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            ...what,
            on,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            ...(state.id ? { talk: state.id } : {}),
          }),
          signal: mine.signal,
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            error?: { code: string };
          } | null;
          throw new ApiError(body?.error?.code ?? 'assistant_failed', response.status, {});
        }
        await listen(response, (event) => {
          if (event.type === 'error') failed = true;
          if (event.type === 'shown' && event.shown.kind !== 'visual') {
            changed = true;
            void refresh();
          }
          setState((s) => told(s, event));
        });
        setState((s) => ({ ...s, work: null }));
      } catch (error) {
        const stopped = mine.signal.aborted;
        failed = !stopped;
        setState((s) => ({
          ...s,
          work: null,
          error: stopped ? null : error instanceof ApiError ? error.code : 'assistant_failed',
          said: s.said.map((x, i) =>
            i === s.said.length - 1 && x.who === 'trame' ? { ...x, cut: true } : x,
          ),
        }));
      } finally {
        running.current = null;
        void readAbout();
        if (changed) void refresh();
      }
      return !failed;
    };
    return {
      ...state,
      open,
      setOpen,
      available: about?.available,
      used: about?.used ?? 0,
      stop,
      look: (id) => setState((s) => ({ ...s, on: id })),
      start: () => {
        stop();
        setState(NOTHING);
      },
      load: async (id) => {
        stop();
        const { messages } = await call<{ messages: Said[] }>('GET', `/v1/me/talks/${id}`);
        setState({ ...NOTHING, id, said: messages, on: drawings(messages).at(-1)?.id ?? null });
      },
      forget: async (id) => {
        await call('DELETE', `/v1/me/talks/${id}`);
        if (state.id === id) {
          stop();
          setState(NOTHING);
        }
      },
      send: (text) => ask({ text }),
      follow: (after) => ask({ after }),
    };
  }, [state, open, about, on, space.id, refresh, readAbout]);

  return <TalkContext.Provider value={talk}>{children}</TalkContext.Provider>;
}
