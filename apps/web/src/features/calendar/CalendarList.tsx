import { type Type } from '@/shared/data/shapes.ts';

import { daysUntil, formatDate, relative } from '@/shared/words/format.ts';
import { openProps } from '@/shared/ui/press.ts';
import { timed } from '@/shared/words/time.ts';

import * as m from '@/paraglide/messages.js';
import { type Item, covers, label } from './items.ts';

/** Every date from the day chosen, however far; what came before opens on demand. */
export function CalendarList({
  items,
  types,
  anchor,
  today,
  earlier,
  slice,
  onEarlier,
  onMore,
  onShow,
}: Readonly<{
  items: Item[];
  types: Type[];
  anchor: string;
  today: string;
  earlier: boolean;
  /** How many days are shown. */
  slice: number;
  onEarlier: () => void;
  onMore: () => void;
  onShow: (item: Item) => void;
}>) {
  // What began before and still runs is on the first day.
  const dayOf = (i: Item) => {
    const day = i.start.slice(0, 10);
    return day < anchor && covers(i, anchor) ? anchor : day;
  };
  const past = items.filter((i) => dayOf(i) < anchor);
  const listed = new Map<string, Item[]>();
  for (const i of earlier ? items : items.filter((x) => dayOf(x) >= anchor))
    listed.set(dayOf(i), [...(listed.get(dayOf(i)) ?? []), i]);
  const shown = [...listed].sort(([a], [b]) => a.localeCompare(b));
  const line = (i: Item, d: string) => {
    const there = i.start.slice(0, 10) === d;
    const warn = i.deadline && daysUntil(i.start) <= 30;
    const type = types.length > 1 ? types.find((t) => t.id === i.entry?.typeId)?.name : undefined;
    const ending =
      !i.end || i.mark
        ? ''
        : i.end.slice(0, 10) > i.start.slice(0, 10)
          ? m.cal_until({ date: formatDate(i.end.slice(0, 10)) })
          : timed(i.end) && there
            ? `${i.start.slice(11, 16)}–${i.end.slice(11, 16)}`
            : '';
    const said = [
      i.outer ? m.calendar_brand() : i.mark ? m.cal_routine() : i.field?.label,
      type,
      ending,
    ];
    return (
      <div key={i.key} className="it click" {...openProps(() => onShow(i))}>
        <span className={warn ? 't num warnc' : 't num'}>
          {timed(i.start) && there ? i.start.slice(11, 16) : m.agenda_all_day()}
        </span>
        <span className="body">
          <b className={warn ? 'warnc' : undefined}>
            {i.color ? <i className="cal-dot" style={{ background: i.color }} /> : null}
            {i.title}
          </b>
          <small>{said.filter(Boolean).join(' · ')}</small>
        </span>
      </div>
    );
  };
  return (
    <div className="cal-list">
      {past.length ? (
        <button
          className="btn sm ghost earlier"
          type="button"
          aria-expanded={earlier}
          onClick={() => onEarlier()}
        >
          {earlier ? m.cal_earlier_hide() : m.cal_earlier({ count: past.length })}
        </button>
      ) : null}
      {shown.slice(0, slice).map(([d, mine]) => (
        <div key={d}>
          <div className="sec-h">
            <h3>
              {label(d, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                ...(d.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
              })}
            </h3>
            <span className="n">{relative(d)}</span>
          </div>
          <section className="blk">{mine.map((i) => line(i, d))}</section>
        </div>
      ))}
      {shown.length > slice ? (
        <button className="btn sm ghost more" type="button" onClick={() => onMore()}>
          {m.cal_more({ count: shown.length - slice })}
        </button>
      ) : null}
      {shown.length ? null : <div className="empty">{m.cal_nothing()}</div>}
    </div>
  );
}
