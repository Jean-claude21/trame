import { type ReactNode } from 'react';

import { atNoon } from '@/shared/words/time.ts';

import * as m from '@/paraglide/messages.js';
import { type Item, covers, label, DAY_FIRST } from './items.ts';

/** A month, or its weeks: each day with its first entries, the rest one click away. */
export function CalendarMonth({
  days,
  anchor,
  today,
  items,
  placing,
  chip,
  target,
  add,
  openDay,
}: Readonly<{
  days: string[];
  anchor: string;
  today: string;
  items: Item[];
  placing: boolean;
  chip: (item: Item, className: string) => ReactNode;
  target: (day: string, at: null) => object;
  add: (day: string, at: null) => void;
  openDay: (day: string) => void;
}>) {
  const on = (day: string) => items.filter((i) => covers(i, day));
  return (
    <div className="mgrid">
      {days.slice(0, 7).map((d) => (
        <div key={d} className="mh">
          {label(d, { weekday: 'short' })}
        </div>
      ))}
      {days.map((d) => (
        <div
          key={d}
          className={[
            'mc',
            d === today ? 'now' : '',
            atNoon(d).getMonth() !== atNoon(anchor).getMonth() ? 'out' : '',
          ].join(' ')}
          onClick={() => add(d, null)}
          {...target(d, null)}
        >
          <button
            type="button"
            className="md"
            onClick={(e) => {
              if (placing) return;
              e.stopPropagation();
              openDay(d);
            }}
          >
            {label(d, { day: 'numeric' })}
          </button>
          {on(d)
            .slice(0, DAY_FIRST)
            .map((i) => chip(i, 'mi'))}
          {on(d).length > DAY_FIRST ? (
            <button
              className="cal-rest"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openDay(d);
              }}
            >
              {m.cal_day_more({ count: on(d).length - DAY_FIRST })}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
