import { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '@trame/design';
import {
  doneOf,
  doneOption,
  feedFields,
  isDone,
  type Names,
  type TableSettings,
} from '@trame/contracts';
import { canPropose, type Entry, type Type } from '@/shared/data/shapes.ts';
import { CardFields, useCover, LinkPicture } from '@/features/fields/index.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatDay, formatWhen, titleOf } from '@/shared/words/format.ts';
import { Markdown } from '@/render/Markdown.tsx';
import { useOpenEntry } from '@/shared/data/open.ts';

import { cardFields } from '@/shared/words/table.ts';
import { dateField } from '@/shared/words/views.ts';
import * as m from '@/paraglide/messages.js';

const SLICE = 20;
/** The address of a source, when it is a page. */
function pageOf(value: unknown): URL | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.hostname.includes('.') ? url : null;
  } catch {
    return null;
  }
}

/**
 * Entries read one under the other (spec 044): the text, where it comes from, its picture, and « done »
 * at hand. What is done leaves the feed; what is ticked now stays in its place until the page changes.
 */
export function FeedView({
  types,
  entries,
  tables,
  names,
}: Readonly<{
  types: Type[];
  entries: Entry[];
  tables: Record<string, TableSettings>;
  names: Names;
}>) {
  const { space, submit } = useConsole();
  const [hide, setHide] = useState(true);
  const [most, setMost] = useState(SLICE);
  const [now, setNow] = useState<Record<string, boolean>>({});
  const writes = canPropose(space.role);
  const doneIn = new Map(types.map((t) => [t.id, doneOf(t.fields)]));
  const overOf = (e: Entry) => {
    const done = doneIn.get(e.typeId);
    return now[e.id] ?? (done ? isDone(done, e.values) : false);
  };
  const left = entries.filter((e) => e.id in now || !overOf(e));
  const kept = hide ? left : entries;
  const ticks = types.some((t) => doneIn.get(t.id));

  async function tick(entry: Entry, over: boolean) {
    const done = doneIn.get(entry.typeId);
    if (!done) return;
    setNow((n) => ({ ...n, [entry.id]: over }));
    // Taken back, a stage returns to the first one; a box is empty.
    const stage = done.kind === 'choice' ? (over ? doneOption(done)! : done.options[0]!) : over;
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: { [done.key]: stage } }] },
      m.toast_entry_saved(),
    );
    if (change?.state !== 'applied')
      setNow((n) => Object.fromEntries(Object.entries(n).filter(([id]) => id !== entry.id)));
  }
  return (
    <div className="pb">
      <div className="fd">
        {ticks ? (
          <div className="fd-bar">
            <span>{m.feed_left({ count: entries.filter((e) => !overOf(e)).length })}</span>
            <label className="check">
              <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
              {m.feed_hide()}
            </label>
          </div>
        ) : null}
        {kept.slice(0, most).map((entry) => {
          const type = types.find((t) => t.id === entry.typeId)!;
          return (
            <Card
              key={entry.id}
              entry={entry}
              type={type}
              named={types.length > 1}
              settings={tables[type.id]}
              names={names}
              over={overOf(entry)}
              {...(doneIn.get(type.id) && writes
                ? { onTick: (over: boolean) => void tick(entry, over) }
                : {})}
            />
          );
        })}
        {kept.length ? null : (
          <div className="empty">{entries.length ? m.feed_all_done() : m.screen_empty()}</div>
        )}
        {kept.length > most ? (
          <button className="btn" type="button" onClick={() => setMost(most + SLICE)}>
            {m.feed_next({ count: kept.length - most })}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Card({
  entry,
  type,
  named,
  settings,
  names,
  over,
  onTick,
}: Readonly<{
  entry: Entry;
  type: Type;
  named: boolean;
  settings: TableSettings | undefined;
  names: Names;
  over: boolean;
  onTick?: (over: boolean) => void;
}>) {
  const open = useOpenEntry();
  const [whole, setWhole] = useState(false);
  const [cut, setCut] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const fields = cardFields('feed', type, settings);
  const { text, link } = feedFields(fields);
  // The text and the page have their place; the other fields chosen come under them.
  const others = fields.filter((f) => f !== text && f !== link);
  const words = text ? String(entry.values[text.key] ?? '').trim() : '';
  useLayoutEffect(() => {
    if (box.current && !whole) setCut(box.current.scrollHeight > box.current.clientHeight + 4);
  }, [words, whole]);
  const page = link ? pageOf(entry.values[link.key]) : null;
  const picture = useCover()(type.fields, entry, settings?.cover);
  const dated = dateField(type);
  const day = dated ? entry.values[dated.key] : undefined;
  const done = doneOf(type.fields);
  return (
    <article className={over ? 'fd-c over' : 'fd-c'}>
      <p className="fd-m">
        {named ? `${type.name} · ` : ''}
        {typeof day === 'string' && day ? formatWhen(day) : formatDay(entry.createdAt)}
        {page ? (
          <>
            {' · '}
            <a href={page.href} target="_blank" rel="noopener noreferrer">
              {page.hostname.replace(/^www\./, '')}
            </a>
          </>
        ) : null}
      </p>
      <h2>
        <button type="button" onClick={() => open(entry.id)}>
          {titleOf(entry)}
        </button>
      </h2>
      {picture?.src ? (
        <img src={picture.src} alt="" loading="lazy" />
      ) : picture?.address ? (
        <LinkPicture address={picture.address} quiet />
      ) : null}
      {words ? (
        <div ref={box} className={whole ? 'fd-t' : cut ? 'fd-t cut fade' : 'fd-t cut'}>
          <Markdown text={words} onEntry={open} />
        </div>
      ) : null}
      <CardFields fields={others} entry={entry} names={names} />
      {cut || onTick ? (
        <div className="fd-a">
          {onTick ? (
            <button
              className={over ? 'btn sm on' : 'btn sm'}
              type="button"
              aria-pressed={over}
              onClick={() => onTick(!over)}
            >
              <Icon name="i-check" />
              {done?.kind === 'choice' ? doneOption(done) : done?.label}
            </button>
          ) : null}
          {cut ? (
            <button
              className="btn sm ghost"
              type="button"
              aria-expanded={whole}
              onClick={() => setWhole(!whole)}
            >
              {whole ? m.feed_less() : m.feed_more()}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
