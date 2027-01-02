import { useEffect, useRef, useState } from 'react';
import { Icon } from '@trame/design';
import { call, canApply, type Change } from './api.ts';
import { useConsole } from './context.tsx';
import { Decisions } from './Decisions.tsx';
import type { ToolCall } from './tools.ts';
import * as m from '@/paraglide/messages.js';

/** What waits for the person's word, counted in the bar and decided without leaving the page. */
export function Yes() {
  const { space, revision } = useConsole();
  const [held, setHeld] = useState<{ proposed: Change[]; calls: ToolCall[] } | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([
      call<{ changes: Change[] }>('GET', `/v1/spaces/${space.id}/changes?state=proposed`),
      call<{ calls: ToolCall[] }>('GET', '/v1/me/tool-calls?state=waiting'),
    ])
      .then(([p, c]) => live && setHeld({ proposed: p.changes, calls: c.calls }))
      // The home page says it too: the bar stays quiet rather than wrong.
      .catch(() => live && setHeld(null));
    return () => {
      live = false;
    };
  }, [space.id, revision]);
  const count = held ? held.proposed.length + held.calls.length : 0;
  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  useEffect(() => {
    if (!count) setOpen(false);
  }, [count]);
  if (!held || !count) return null;
  const name = canApply(space.role) ? m.yes_waits() : m.yes_proposed();
  return (
    <>
      <button
        ref={button}
        className="yes"
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
      >
        <Icon name="i-check" />
        <span>{name}</span>
        <span className="cnt">{count}</span>
      </button>
      {open ? (
        <>
          <div className="menu-catch" onClick={() => setOpen(false)} />
          <div className="yes-box" role="dialog" aria-label={name} tabIndex={-1} ref={box}>
            <h2>{name}</h2>
            <Decisions proposed={held.proposed} calls={held.calls} />
          </div>
        </>
      ) : null}
    </>
  );
}
