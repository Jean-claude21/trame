import { useNavigate } from '@tanstack/react-router';
import { addDays, comingOn, listOf, monthly, type ListSettings } from '@trame/contracts';
import type { Entry, Operation, Type } from '@/shared/data/shapes.ts';
import { titleOf, longDay } from '@/shared/words/format.ts';
import { iso } from '@/shared/words/time.ts';
import { Leaf } from './Leaf.tsx';
import { everyText, sumText } from './NoticeCard.tsx';
import * as m from '@/paraglide/messages.js';

/** How long before the next time one is reminded. */
const AHEAD = 3;

/** All that comes back (spec 139): what it costs a month and a year, then each with its next time. */
export function BackCard({
  list,
  type,
  entries,
  onWrite,
}: Readonly<{
  list: ListSettings;
  type: Type;
  entries: Entry[];
  onWrite?: ((ops: Operation[], said: string) => void) | undefined;
}>) {
  const navigate = useNavigate();
  const today = iso(new Date());
  const field = type.fields.find((f) => f.kind === 'money' || f.kind === 'number');
  const rows = listOf(
    list,
    type.fields,
    entries.filter((e) => e.typeId === type.id),
    today,
  ).map((e) => {
    const held = field && e.values[field.key];
    const money = held && typeof held === 'object' && 'currency' in held ? held : null;
    const every = Number((list.every && e.values[list.every]) || 1);
    return {
      entry: e,
      on: comingOn(list, type.fields, e, today) ?? today,
      every,
      amount: Number(money ? money.amount : (held ?? 0)) || 0,
      currency: money ? String(money.currency) : undefined,
      stop: list.stop ? e.values[list.stop] : undefined,
    };
  });
  if (!rows.length) return <p className="dash-sum">{m.overview_nothing_ahead()}</p>;
  const currencies = [...new Set(rows.map((r) => r.currency))];
  return (
    <div className="backs">
      {currencies.map((currency) => {
        const amount = rows
          .filter((r) => r.currency === currency)
          .reduce((sum, r) => sum + monthly(r.amount, r.every), 0);
        return (
          <p className="dash-sum" key={currency ?? ''}>
            <b>{sumText({ amount, currency })}</b> {m.back_month()}{' '}
            <b>{sumText({ amount: amount * 12, currency })}</b> {m.back_year()}
          </p>
        );
      })}
      <ul>
        {rows.map(({ entry, on, every, amount, currency, stop }) => {
          const name = titleOf(entry);
          const before = addDays(on, -AHEAD) > today ? addDays(on, -AHEAD) : today;
          return (
            <li key={entry.id}>
              <button
                type="button"
                className="bk"
                data-entry={entry.id}
                onClick={() =>
                  void navigate({
                    to: '.',
                    search: (p: Record<string, unknown>) => ({ ...p, e: entry.id, add: undefined }),
                  })
                }
              >
                <Leaf on={on} />
                <span>
                  <b>{name}</b>
                  <small>{everyText(every)}</small>
                </span>
                <span className="p num">
                  <b>{sumText({ amount, currency })}</b>
                  <small>
                    {m.back_a_year({
                      sum: sumText({ amount: monthly(amount, every) * 12, currency }),
                    })}
                  </small>
                </span>
              </button>
              {!list.stop ? null : typeof stop === 'string' ? (
                <span className="bk-stop">
                  <small>{m.back_stop_on({ day: longDay(stop) })}</small>
                  {onWrite ? (
                    <button
                      type="button"
                      className="btn sm ghost"
                      aria-label={`${m.back_keep()} : ${name}`}
                      onClick={
                        () =>
                        onWrite([{ op: 'entry.update', entry: entry.id, values: { [list.stop!]: null } }], m.back_kept({ name })) // prettier-ignore
                      }
                    >
                      {m.back_keep()}
                    </button>
                  ) : null}
                </span>
              ) : onWrite ? (
                <button
                  type="button"
                  className="btn sm ghost"
                  aria-label={`${m.back_stop()} : ${name}`}
                  onClick={
                    () =>
                    onWrite([{ op: 'entry.update', entry: entry.id, values: { [list.stop!]: before } }], m.back_stop_done({ day: longDay(before) })) // prettier-ignore
                  }
                >
                  {m.back_stop()}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
