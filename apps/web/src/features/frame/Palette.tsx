import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { useFinding, RowMark } from './finding.tsx';
import { Marked } from '@/shared/ui/Marked.tsx';
import * as m from '@/paraglide/messages.js';

/**
 * The palette (mockup `pal`): search by words in the space, jot what was written as a note, or go
 * somewhere. Opened by Ctrl K / ⌘ K, the top field and the phone's « Chercher ».
 */
export function Palette({ onClose }: Readonly<{ onClose: () => void }>) {
  const { space, spaces } = useConsole();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => input.current?.focus(), []);

  const groups = useFinding(query, onClose);
  const rows = groups.flatMap((g) => g.rows);
  const current = Math.min(active, Math.max(rows.length - 1, 0));
  useEffect(() => setActive(0), [groups]);
  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>(`[data-row="${current}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((current + 1) % Math.max(rows.length, 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((current - 1 + rows.length) % Math.max(rows.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      rows[current]?.run();
    }
  }

  let index = 0;
  return (
    <>
      <div className="scrim on" onClick={onClose} />
      <div className="pal on" role="dialog" aria-modal="true" aria-label={m.palette_label()}>
        <div className="pal-in">
          <Icon name="i-search" />
          <input
            ref={input}
            value={query}
            placeholder={m.palette_placeholder()}
            aria-label={m.palette_placeholder()}
            maxLength={500}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={key}
          />
          <button
            className="iconbtn"
            type="button"
            aria-label={m.close()}
            title={m.close()}
            onClick={onClose}
          >
            <Icon name="i-x" />
          </button>
        </div>
        <div className="pal-l" ref={list}>
          {groups.map((group) => (
            <div key={group.title}>
              <div className="pal-g">{group.title}</div>
              {group.rows.map((row) => {
                const at = index++;
                return (
                  <button
                    key={row.key}
                    type="button"
                    className={`po${at === current ? ' on' : ''}`}
                    data-row={at}
                    onMouseMove={() => setActive(at)}
                    onClick={row.run}
                  >
                    <RowMark row={row} />
                    <b>
                      <Marked text={row.label} query={row.key.startsWith('go:') ? '' : query} />
                    </b>
                    {row.hint ? (
                      <small>
                        <Marked text={row.hint} query={row.key.startsWith('f:') ? query : ''} />
                      </small>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="pal-f">
          {spaces.length > 1 ? <span>{m.palette_in({ space: space.name })}</span> : null}
          <span>
            <kbd>↵</kbd>
            {m.palette_open()}
          </span>
          <span>
            <kbd>{m.key_escape()}</kbd>
            {m.palette_close()}
          </span>
        </div>
      </div>
    </>
  );
}
