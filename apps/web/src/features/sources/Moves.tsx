import { useEffect, useState } from 'react';
import { call } from '@/shared/data/api.ts';
import { failure } from '@/shared/data/context.tsx';
import { formatAmount, formatDay } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';
import { SayForm, type Sort } from '@/features/follows/index.ts';
import type { Place } from './places.ts';

interface Detail {
  key: string;
  label: string;
  kind: string;
  settings?: { currency?: string };
}
interface Line {
  id: string;
  values: Record<string, unknown>;
  like?: string;
  sort?: string;
  side?: -1 | 1;
  said?: { name: string | null; sort: string | null };
  unclear?: true;
}
interface Look {
  details: Detail[];
  items: Line[];
  sorts: Sort[];
}
type Way = 'all' | 'out' | 'in';
const WAYS: [Way, () => string][] = [
  ['all', m.source_all_ways],
  ['out', m.source_out],
  ['in', m.source_in],
];
/** Said by the sign of the figure already: naming them would only repeat it. */
const PLAIN = (sorts: Sort[], line: Line) =>
  line.sort === sorts.find((s) => s.side === line.side)?.id;

/** The latest of a place, by day: read there, shown here, kept nowhere. */
export function Moves({
  tool,
  place,
  few,
}: Readonly<{ tool: string; place: Place; few?: boolean }>) {
  const [look, setLook] = useState<Look | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [way, setWay] = useState<Way>('all');
  const [open, setOpen] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let here = true;
    call<Look>('GET', `/v1/me/sources/${tool}/look?place=${encodeURIComponent(place.id)}`).then(
      (r) => here && setLook(r),
      (error: unknown) => here && setWrong(failure(error)),
    );
    return () => {
      here = false;
    };
  }, [tool, place.id, version]);
  if (wrong)
    return (
      <p className="err" role="alert">
        {wrong}
      </p>
    );
  if (!look)
    return (
      <p className="muted" role="status">
        {m.source_reading()}
      </p>
    );
  const date = look.details.find((d) => d.kind === 'date')?.key ?? '';
  const figure = look.details.find((d) => d.kind === 'money' || d.kind === 'number');
  const unit = figure?.settings?.currency ?? place.figure?.unit ?? 'EUR';
  const valueOf = (i: Line) => Number(figure ? i.values[figure.key] : 0);
  const both = look.items.some((i) => valueOf(i) < 0) && look.items.some((i) => valueOf(i) > 0);
  const going = look.items.filter(
    (i) => !both || way === 'all' || (way === 'out' ? valueOf(i) < 0 : valueOf(i) > 0),
  );
  const sorted = going.sort((a, b) =>
    String(b.values[date] ?? '').localeCompare(String(a.values[date] ?? '')),
  );
  const shown = all ? sorted : sorted.slice(0, few ? 5 : 20);
  const days = [...new Set(shown.map((i) => String(i.values[date] ?? '').slice(0, 10)))];
  if (!sorted.length) return <p className="muted">{m.source_empty()}</p>;
  return (
    <div className="moves">
      {both ? (
        <div className="moves-ways" role="group" aria-label={m.source_ways()}>
          {WAYS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={way === id} onClick={() => setWay(id)}>
              {label()}
            </button>
          ))}
        </div>
      ) : null}
      {days.map((day) => (
        <section key={day}>
          {day ? <h4>{formatDay(`${day}T12:00:00`)}</h4> : null}
          <ul>
            {shown
              .filter((i) => String(i.values[date] ?? '').slice(0, 10) === day)
              .map((i) => (
                <MoveLine
                  key={i.id}
                  line={i}
                  sorts={look.sorts}
                  tool={tool}
                  figure={figure ? { value: valueOf(i), unit: unit } : null}
                  open={open === i.id}
                  onOpen={(on) => setOpen(on ? i.id : '')}
                  onSaid={() => {
                    setOpen('');
                    setVersion((v) => v + 1);
                  }}
                />
              ))}
          </ul>
        </section>
      ))}
      {sorted.length > shown.length ? (
        <button className="btn sm" type="button" onClick={() => setAll(true)}>
          {m.source_all({ count: sorted.length })}
        </button>
      ) : null}
      <p className="muted">{m.source_kept()}</p>
    </div>
  );
}

/** One line: its name, why, how much; touched, it says what it is and can be put right. */
function MoveLine({
  line,
  sorts,
  tool,
  figure,
  open,
  onOpen,
  onSaid,
}: Readonly<{
  line: Line;
  sorts: Sort[];
  tool: string;
  figure: { value: number; unit: string } | null;
  open: boolean;
  onOpen: (on: boolean) => void;
  onSaid: () => void;
}>) {
  const name = String(line.values.title || m.source_untitled());
  const note = typeof line.values.note === 'string' ? line.values.note : '';
  const sort = sorts.find((s) => s.id === line.sort);
  const row = (
    <>
      <span>
        {name}
        {line.values.waiting ? <small>{m.source_waiting()}</small> : null}
        {line.unclear ? <small className="tosay">{m.source_unclear()}</small> : null}
        {sort && !line.unclear && !PLAIN(sorts, line) ? <small>{sort.name}</small> : null}
        {note ? <em>{note}</em> : null}
      </span>
      {figure ? (
        <b className={figure.value > 0 ? 'in' : undefined}>
          {formatAmount({ amount: String(figure.value), currency: figure.unit }, { signed: true })}
        </b>
      ) : null}
    </>
  );
  if (!line.like || !sorts.length) return <li>{row}</li>;
  return (
    <li className="says">
      <button
        type="button"
        aria-expanded={open}
        title={m.source_say({ name })}
        onClick={() => onOpen(!open)}
      >
        {row}
      </button>
      {open ? (
        <SayForm
          tool={tool}
          like={line.like}
          name={name}
          sorts={sorts.filter((s) => !s.side || s.side === line.side)}
          sort={line.unclear ? undefined : line.sort}
          said={line.said}
          onSaid={onSaid}
          onCancel={() => onOpen(false)}
        />
      ) : null}
    </li>
  );
}
