import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon, Mascot } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { useFinding, type Row, RowMark } from './finding.tsx';
import { Marked } from '@/shared/ui/Marked.tsx';
import { GiveButton } from '@/features/talk/index.ts';
import { allHolders } from '@/shared/words/holders.tsx';
import { CallButton } from './Plus.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** Asks the field to take the words: Ctrl K, and a page's own « write » button. */
export const DOCK = 'trame:dock';

/** The one field of every page: ask, keep a note, find, open, give a file, call (spec 117). */
export function Dock({ path, mac }: Readonly<{ path: string; mac: boolean }>) {
  const talk = useTalk();
  const { structure, viewer } = useConsole();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [low, setLow] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLFormElement>(null);
  const done = useCallback(() => {
    setText('');
    setOpen(false);
    input.current?.blur();
  }, []);
  const found = useFinding(text, done);
  const words = text.trim();
  const ask: Row[] =
    words && talk.available
      ? [
          {
            key: 'ask',
            icon: 'i-chat',
            label: m.dock_ask({ text: words }),
            hint: '',
            run: () => {
              done();
              talk.setOpen(true);
              // Refused before an answer: the words wait in the conversation.
              void talk.send(words).then((sent) => sent || talk.write(words));
            },
          },
        ]
      : [];
  // While words are written, the pages come only when one is named.
  const named = (label: string) => label.toLowerCase().includes(words.toLowerCase());
  const shown = found
    .map((g) =>
      words && g.title === m.palette_go()
        ? { ...g, rows: g.rows.filter((r) => named(r.label)) }
        : g,
    )
    .filter((g) => g.rows.length || g.title !== m.palette_go());
  // The first letters of a page or a topic: it is what one wants to open.
  const starts = (g: (typeof shown)[number]) =>
    words.length > 1 &&
    g.title === m.palette_go() &&
    g.rows.some((r) => r.label.toLowerCase().startsWith(words.toLowerCase()));
  const groups = [
    ...shown.filter(starts),
    ...(ask.length ? [{ title: m.dock_ask_group(), rows: ask }] : []),
    ...shown.filter((g) => !starts(g)),
  ];
  const rows = groups.flatMap((g) => g.rows);
  const current = Math.min(active, Math.max(rows.length - 1, 0));

  useEffect(() => setActive(0), [text]);
  useEffect(() => {
    const take = () => {
      setLow(false);
      setOpen(true);
      requestAnimationFrame(() => input.current?.focus());
    };
    window.addEventListener(DOCK, take);
    return () => window.removeEventListener(DOCK, take);
  }, []);
  // Reading down a page, it makes itself small; going up, or touched, it is whole again.
  useEffect(() => {
    setLow(false);
    const last = new WeakMap<Element, number>();
    const scrolled = (e: Event) => {
      const at = e.target;
      if (!(at instanceof HTMLElement) || !at.closest('#view')) return;
      const before = last.get(at) ?? 0;
      if (Math.abs(at.scrollTop - before) < 6) return;
      last.set(at, at.scrollTop);
      setLow(at.scrollTop > before && at.scrollTop > 40);
    };
    document.addEventListener('scroll', scrolled, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', scrolled, { capture: true });
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open]);

  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (open && words) setOpen(false);
      else done();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((current + step + rows.length) % Math.max(rows.length, 1));
    }
  }
  const holder = allHolders(structure).find((h) => path.split('/').includes(h.id));
  const small = low && !open && !words;
  let index = 0;
  return (
    <form
      ref={box}
      className={`dock${small ? ' low' : ''}`}
      autoComplete="off"
      onFocus={() => setLow(false)}
      onSubmit={(e) => {
        e.preventDefault();
        if (words || open) rows[current]?.run();
        else talk.setOpen(true);
      }}
    >
      {open && rows.length ? (
        <div className="dock-l" id="dock-list" role="listbox" aria-label={m.palette_label()}>
          {groups.map((group) => (
            <div key={group.title}>
              <div className="pal-g">{group.title}</div>
              {group.rows.map((row) => {
                const at = index++;
                return (
                  <button
                    key={row.key}
                    id={`dock-${at}`}
                    type="button"
                    role="option"
                    aria-selected={at === current}
                    tabIndex={-1}
                    className={`po${at === current ? ' on' : ''}`}
                    onMouseMove={() => setActive(at)}
                    onClick={row.run}
                  >
                    <RowMark row={row} />
                    <b>
                      <Marked text={row.label} query={/^[fe]:/.test(row.key) ? text : ''} />
                    </b>
                    {row.hint ? <small>{row.hint}</small> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
      <span className="dock-who" aria-hidden="true">
        <Mascot kind={viewer.mascot} mood="rest" />
      </span>
      <input
        ref={input}
        value={text}
        maxLength={500}
        role="combobox"
        aria-expanded={open}
        aria-controls="dock-list"
        aria-activedescendant={open && rows.length ? `dock-${current}` : undefined}
        aria-label={m.dock_field()}
        placeholder={holder ? m.dock_field_in({ name: holder.name }) : m.dock_field()}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(Boolean(e.target.value.trim()));
        }}
        onKeyDown={key}
      />
      <kbd>{mac ? m.palette_key_mac() : m.palette_key()}</kbd>
      <span className="dock-more">
        <GiveButton onGiven={() => talk.setOpen(true)} />
        {talk.notes && talk.available && !talk.call ? (
          <button
            className="iconbtn"
            type="button"
            aria-label={m.note_start()}
            title={m.note_start()}
            onClick={() => {
              talk.setOpen(true);
              void talk.startNote();
            }}
          >
            <Icon name="i-mic" />
          </button>
        ) : null}
        <CallButton />
        <CallButton video />
      </span>
      <button
        className="dock-go"
        type="submit"
        aria-label={words ? m.talk_send() : m.dock_open()}
        title={words ? m.talk_send() : `${m.talk_title()} (${m.talk_key()})`}
      >
        <Icon name={words ? 'i-back' : 'i-chat'} />
      </button>
    </form>
  );
}
