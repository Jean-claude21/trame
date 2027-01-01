import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon, type IconName } from '@trame/design';
import { doneOption } from '@trame/contracts';
import { isComputed, isLocked, type Entry, type Field, type Value } from './api.ts';
import { CellEditor } from './CellEditor.tsx';
import { useConsole } from './context.tsx';
import { LinkCard } from './previews.tsx';
import { useClose } from './SheetHead.tsx';
import { ValueView } from './ValueView.tsx';
import * as m from '@/paraglide/messages.js';

/** The choice that says where an entry stands: a few steps, the last of which means done. */
type Steps = Extract<Field, { kind: 'choice' }>;
const MOST_STEPS = 5;
export const stepsOf = (fields: Field[]): Steps | null => {
  const found = fields.find((f) => f.kind === 'choice' && doneOption(f) !== null) as
    Steps | undefined;
  return found && !found.multiple && found.options.length <= MOST_STEPS ? found : null;
};

/** The entries before and after this one, in the order the page beside shows them. */
function useNeighbours(id: string, ready: unknown) {
  const [around, setAround] = useState<(string | undefined)[]>([]);
  useEffect(() => {
    const shown = [...document.querySelectorAll<HTMLElement>('.vbody [data-entry]')];
    const ids = [...new Set(shown.map((e) => e.dataset.entry!))];
    const at = ids.indexOf(id);
    setAround(at < 0 ? [] : [ids[at - 1], ids[at + 1]]);
    shown.find((e) => e.dataset.entry === id)?.scrollIntoView({ block: 'nearest' });
  }, [id, ready]);
  return around;
}

export interface Gesture {
  icon: IconName;
  name: string;
  act: () => void;
}

/** The top of a record (spec 121): where it is, its neighbours, its rarer gestures, the way out. */
export function RecordHead({
  id,
  ready,
  path,
  gestures,
}: Readonly<{ id: string; ready: unknown; path: string; gestures: Gesture[] }>) {
  const close = useClose();
  const navigate = useNavigate();
  const [more, setMore] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const [before, after] = useNeighbours(id, ready);
  const go = (e: string | undefined) =>
    void navigate({ to: '.', search: (p: Record<string, unknown>) => ({ ...p, e }) });
  return (
    <div className="sh-h rec-h">
      <p title={path}>{path}</p>
      {before || after ? (
        <>
          <button
            className="iconbtn back"
            type="button"
            disabled={!before}
            aria-label={m.record_prev()}
            title={m.record_prev()}
            onClick={() => go(before)}
          >
            <Icon name="i-chev" />
          </button>
          <button
            className="iconbtn"
            type="button"
            disabled={!after}
            aria-label={m.record_next()}
            title={m.record_next()}
            onClick={() => go(after)}
          >
            <Icon name="i-chev" />
          </button>
        </>
      ) : null}
      {gestures.length ? (
        <button
          ref={button}
          className="iconbtn"
          type="button"
          aria-haspopup="true"
          aria-expanded={more}
          aria-label={m.record_more()}
          title={m.record_more()}
          onClick={() => setMore(!more)}
          onKeyDown={(e) => e.key === 'Escape' && setMore(false)}
        >
          <Icon name="i-more" />
        </button>
      ) : null}
      <button
        className="iconbtn"
        type="button"
        aria-label={m.close()}
        title={m.close()}
        onClick={close}
      >
        <Icon name="i-x" />
      </button>
      {more ? (
        <>
          <div className="drop-catch" onClick={() => setMore(false)} />
          <div
            className="rec-more"
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              setMore(false);
              button.current?.focus();
            }}
          >
            {gestures.map((g, i) => (
              <button
                key={g.name}
                type="button"
                autoFocus={i === 0}
                onClick={() => {
                  setMore(false);
                  g.act();
                }}
              >
                <Icon name={g.icon} />
                {g.name}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Where the entry stands, step after step; a step is one click, and can be undone. */
export function Way({
  field,
  entry,
  writes,
  onDone,
}: Readonly<{ field: Steps; entry: Entry; writes: boolean; onDone: () => void }>) {
  const { submit } = useConsole();
  const at = field.options.indexOf(String(entry.values[field.key] ?? ''));
  async function set(option: string) {
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: { [field.key]: option } }] },
      m.toast_entry_saved(),
    );
    if (change) onDone();
  }
  return (
    <ol className="way" aria-label={field.label || m.record_way()}>
      {field.options.map((o, i) => (
        <li key={o} className={i <= at ? 'done' : undefined}>
          <button
            type="button"
            disabled={!writes || isLocked(field)}
            aria-pressed={i === at}
            onClick={() => i !== at && void set(o)}
          >
            <i>{i <= at ? <Icon name="i-check" /> : null}</i>
            {o}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** One value of the record, changed where it stands. `big`: its name, as the title. */
export function RecordField({
  entry,
  field,
  writes,
  linked,
  big,
  children,
}: Readonly<{
  entry: Entry;
  field: Field;
  writes: boolean;
  /** What its links point to, by name. */
  linked: { id: string; title: string }[];
  big?: boolean;
  children?: ReactNode;
}>) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const pen = useRef<HTMLButtonElement>(null);
  const value = entry.values[field.key];
  const may = writes && !isLocked(field) && field.kind !== 'file';
  const stop = (refocus: boolean) => {
    setEditing(false);
    if (refocus) setTimeout(() => pen.current?.focus());
  };
  const shown = children ?? (
    <Shown
      field={field}
      value={value}
      linked={linked}
      onOpen={(e) =>
        void navigate({ to: '.', search: (p: Record<string, unknown>) => ({ ...p, e }) })
      }
    />
  );
  const edit = may ? (
    <button
      ref={pen}
      className="iconbtn rec-pen"
      type="button"
      aria-label={m.record_field({ name: field.label })}
      title={m.record_field({ name: field.label })}
      onClick={() => setEditing(true)}
    >
      <Icon name="i-pen" />
    </button>
  ) : null;
  const body = editing ? <CellEditor entry={entry} field={field} onClose={stop} /> : shown;
  /** A click on the value opens it too, unless it was for something in it. */
  const press = (e: React.MouseEvent) => {
    if (may && !editing && !(e.target as HTMLElement).closest('a,button,input,select'))
      setEditing(true);
  };
  if (big)
    return (
      <h2 className={may ? 'may' : undefined} onClick={press}>
        {body}
        {editing ? null : edit}
      </h2>
    );
  return (
    <div className={`rec-r${may ? ' may' : ''}${editing ? ' ed' : ''}`}>
      <dt>{field.label}</dt>
      <dd onClick={press}>
        {body}
        {isComputed(field) ? <small className="how-c">{m.how_computed()}</small> : null}
        {editing ? null : edit}
      </dd>
      {field.kind === 'text' && field.format === 'url' && typeof value === 'string' && !editing ? (
        <LinkCard address={value} />
      ) : null}
    </div>
  );
}

function Shown({
  field,
  value,
  linked,
  onOpen,
}: Readonly<{
  field: Field;
  value: Value | undefined;
  linked: { id: string; title: string }[];
  onOpen: (id: string) => void;
}>) {
  if (value === undefined && field.kind !== 'checkbox') return <span className="none">—</span>;
  if (field.kind === 'link')
    return (
      <span className="rec-links">
        {[value].flat().map((id) => (
          <button key={String(id)} type="button" className="lk" onClick={() => onOpen(String(id))}>
            {linked.find((l) => l.id === id)?.title || m.entry_untitled()}
          </button>
        ))}
      </span>
    );
  return <ValueView field={field} value={value} />;
}
