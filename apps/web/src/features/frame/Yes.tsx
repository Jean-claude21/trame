import { useEffect, useRef, useState } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { canApply, type Change } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Decisions } from './Decisions.tsx';
import type { Same } from '@/features/follows/index.ts';
import type { ToolCall } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';

/** What waits for the person's word, counted in the bar and decided without leaving the page. */
export function Yes() {
  const { space, revision } = useConsole();
  const [held, setHeld] = useState<{
    proposed: Change[];
    calls: ToolCall[];
    sames: Same[];
  } | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([
      call<{ changes: Change[] }>('GET', `/v1/spaces/${space.id}/changes?state=proposed`),
      call<{ calls: ToolCall[] }>('GET', '/v1/me/tool-calls?state=waiting'),
      call<{ sames: Same[] }>('GET', '/v1/me/follows/sames'),
    ])
      .then(([p, c, s]) => live && setHeld({ proposed: p.changes, calls: c.calls, sames: s.sames }))
      // The home page says it too: the bar stays quiet rather than wrong.
      .catch(() => live && setHeld(null));
    return () => {
      live = false;
    };
  }, [space.id, revision]);
  const count = held ? held.proposed.length + held.calls.length + held.sames.length : 0;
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
            <Decisions proposed={held.proposed} calls={held.calls} sames={held.sames} />
          </div>
        </>
      ) : null}
    </>
  );
}
