import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  isBareTick,
  marksOf,
  tickValues,
  trackProblem,
  type Mark,
  type TrackSettings,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import {
  call,
  canAddIn,
  canShape,
  MAX_ENTRIES,
  type EntriesRead,
  type Entry,
  type Type,
  type View,
} from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { defaultsOf } from '@/features/fields/index.ts';
import { formatDate, formatNumber, titleOf } from '@/shared/words/format.ts';
import { needsForm } from '@/shared/words/views.ts';
import { addDays, atNoon, iso, monday } from '@/shared/words/time.ts';

interface Row {
  value: string;
  title: string;
  perWeek: number | null;
  /** Its own entry, when rows are entries. */
  entry?: string;
}
const MAX_ROWS = 60;
const label = (day: string, options: Intl.DateTimeFormatOptions) =>
  atNoon(day).toLocaleDateString(getLocale() === 'fr' ? 'fr-FR' : 'en-GB', options);

/** Entries of these collections: those already read, and the others read here. */
function useEntriesOf(types: string[], have: Entry[], held: string[]): Entry[] | null {
  const { space, revision } = useConsole();
  const missing = types.filter((t) => !held.includes(t)).join(',');
  const [read, setRead] = useState<Entry[] | null>(null);
  useEffect(() => {
    if (!missing) return;
    // Of what is shared with them, all was read: the rest is not theirs to see.
    if (space.shared) return setRead([]);
    let on = true;
    Promise.all(
      missing
        .split(',')
        .map((t) =>
          call<EntriesRead>('GET', `/v1/spaces/${space.id}/entries?type=${t}&limit=${MAX_ENTRIES}`),
        ),
    )
      .then((all) => on && setRead(all.flatMap((r) => r.entries)))
      .catch(() => on && setRead([]));
    return () => {
      on = false;
    };
  }, [missing, space.id, space.shared, revision]);
  return useMemo(() => (missing ? read && [...have, ...read] : have), [missing, read, have]);
}

/**
 * Rows to do again, a column per day, one click to say it is done (spec 043). A tick is an entry of
 * the log; taking it back removes that entry only when it says nothing more.
 */
export function TrackerView({
  view,
  entries,
  rows: keptRows,
  held,
  compact = false,
}: Readonly<{
  view: View;
  /** What the page read, and the collections it read. */
  entries: Entry[];
  held: string[];
  /** The rows the view keeps, when their collection is one of its own. */
  rows: Entry[];
  /** In a dashboard: this week only. */
  compact?: boolean;
}>) {
  const { space, structure, viewer, submit } = useConsole();
  const navigate = useNavigate();
  const track = view.layout.track;
  const log = structure.types.find((t) => t.id === track?.type);
  const by = log?.fields.find((f) => f.key === track?.row);
  const rowType = by?.kind === 'link' ? structure.types.find((t) => t.id === by.target) : undefined;
  const all = useEntriesOf(
    [log?.id, rowType?.id].filter((id) => id !== undefined),
    entries,
    held,
  );
  const [span, setSpan] = useState<'week' | 'month'>('week');
  const today = iso(new Date());
  const [anchor, setAnchor] = useState(today);
  const [picked, setPicked] = useState<{ row: Row; day: string } | null>(null);
  // What was just clicked shows at once; the reading that follows takes over.
  const [said, setSaid] = useState<Record<string, boolean>>({});
  useEffect(() => setSaid({}), [all]);
  const days = useMemo(() => {
    if (span === 'week') return Array.from({ length: 7 }, (_, i) => addDays(monday(anchor), i));
    const first = `${anchor.slice(0, 7)}-01`;
    const out: string[] = [];
    for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) out.push(d);
    return out;
  }, [span, anchor]);
  if (!track || !log || !by || trackProblem(track, log.fields, rowType?.fields))
    return (
      <div className="empty">
        <p>{m.track_gone()}</p>
        {canShape(space) ? (
          <Link
            className="btn sm"
            to="."
            search={(p: Record<string, unknown>) => ({
              ...p,
              add: `view:${view.id}`,
              e: undefined,
            })}
          >
            <Icon name="i-pen" />
            {m.track_fix()}
          </Link>
        ) : null}
      </div>
    );
  if (!all) return <div className="empty">{m.track_reading()}</div>;
  const settings: TrackSettings = track;
  const goalOf = (e: Entry) => {
    const n = track.perWeek ? e.values[track.perWeek] : undefined;
    return typeof n === 'number' && n > 0 ? n : null;
  };
  const rows: Row[] =
    by.kind === 'choice'
      ? by.options.map((o) => ({ value: o, title: o, perWeek: null }))
      : by.kind === 'person'
        ? structure.people.map((p) => ({ value: p.id, title: p.name, perWeek: null }))
        : (held.includes(rowType!.id) ? keptRows : all.filter((e) => e.typeId === rowType!.id))
            // In the order they were made.
            .map((e) => ({ value: e.id, title: titleOf(e), perWeek: goalOf(e), entry: e.id }))
            .reverse();
  const logged = all.filter((e) => e.typeId === log.id);
  const marks = marksOf(track, log.fields, logged, days);
  const writes = canAddIn(space, log.id);
  const amount = log.fields.find((f) => f.key === track.amount);
  const open = (id: string) =>
    void navigate({
      to: '.',
      search: (p: Record<string, unknown>) => ({ ...p, e: id, add: undefined }),
    });
  const goTo = (n: number) => {
    setPicked(null);
    if (span === 'week') return setAnchor(addDays(anchor, 7 * n));
    const a = atNoon(anchor);
    setAnchor(iso(new Date(a.getFullYear(), a.getMonth() + n, 1, 12)));
  };

  async function tick(row: Row, day: string, n?: number) {
    setPicked(null);
    const key = `${row.value}|${day}`;
    setSaid((s) => ({ ...s, [key]: true }));
    const mark = marks.get(row.value)?.get(day);
    const values = tickValues(settings, log!.fields, row, day, n);
    // What was planned that day is what gets done, rather than a second entry beside it.
    const planned = mark?.open[0];
    const change = await submit(
      {
        ops: [
          planned
            ? {
                op: 'entry.update',
                entry: planned,
                values: Object.fromEntries(
                  Object.entries(values).filter(
                    ([k]) => !['title', settings.row, settings.date].includes(k),
                  ),
                ),
              }
            : { op: 'entry.create', type: log!.id, values },
        ],
      },
      m.track_ticked({ name: row.title }),
    );
    if (change?.state !== 'applied') setSaid({});
  }
  async function untick(row: Row, day: string, id: string) {
    const entry = logged.find((e) => e.id === id);
    const bare =
      entry &&
      isBareTick(
        settings,
        log!.fields,
        entry.values,
        row.title,
        defaultsOf(log!.fields, viewer.id),
      );
    // An entry that says more than its tick is opened, never removed by a click.
    if (!bare) return open(id);
    setPicked(null);
    setSaid((s) => ({ ...s, [`${row.value}|${day}`]: false }));
    const change = await submit(
      { ops: [{ op: 'entry.delete', entry: id }] },
      m.track_unticked({ name: row.title }),
    );
    if (change?.state !== 'applied') setSaid({});
  }
  function press(row: Row, day: string, mark: Mark | undefined) {
    const n = mark?.done.length ?? 0;
    if (day > today) return mark?.open[0] ? open(mark.open[0]) : undefined;
    if (!writes) return n ? open(mark!.done[0]!) : undefined;
    // A number to write, or several entries to tell apart: a small panel asks.
    if (amount || n > 1) return setPicked({ row, day });
    if (n) return void untick(row, day, mark!.done[0]!);
    if (needsForm(log!) && !mark?.open.length)
      return void navigate({
        to: '.',
        search: (p: Record<string, unknown>) => ({
          ...p,
          e: undefined,
          add: log!.id,
          at: `${settings.row}=${row.value}`,
        }),
      });
    void tick(row, day);
  }

  const cell = (row: Row, day: string) => {
    const mark = marks.get(row.value)?.get(day);
    const now = said[`${row.value}|${day}`];
    const done = now ?? Boolean(mark?.done.length);
    const planned = !done && Boolean(mark?.open.length);
    const later = day > today;
    const n = done && mark?.amount != null ? formatNumber(mark.amount) : null;
    const on = label(day, { weekday: 'long', day: 'numeric', month: 'long' });
    const say = n
      ? m.track_cell_amount({ name: row.title, day: on, amount: n })
      : (done ? m.track_cell_done : planned ? m.track_cell_open : m.track_cell_empty)({
          name: row.title,
          day: on,
        });
    return (
      <button
        key={day}
        type="button"
        className={[
          'tk-c',
          done ? 'on' : planned ? 'open' : '',
          day === today ? 'now' : '',
          picked?.row.value === row.value && picked.day === day ? 'sel' : '',
        ].join(' ')}
        aria-pressed={done}
        aria-label={say}
        title={say}
        disabled={(later && !planned) || (!writes && !done && !planned)}
        onClick={() => press(row, day, mark)}
      >
        <i>
          {n ? <span className="num">{n}</span> : null}
          {done && !n ? <Icon name="i-check" /> : null}
        </i>
      </button>
    );
  };
  const daysDone = (row: Row) =>
    days.filter(
      (d) => said[`${row.value}|${d}`] ?? Boolean(marks.get(row.value)?.get(d)?.done.length),
    ).length;

  return (
    <div className={`tk ${span}${compact ? ' small' : ''}`}>
      {compact ? null : (
        <div className="cal-bar">
          <button
            className="iconbtn"
            type="button"
            aria-label={m.agenda_previous()}
            onClick={() => goTo(-1)}
          >
            <Icon name="i-back" />
          </button>
          <button className="btn sm" type="button" onClick={() => setAnchor(today)}>
            {m.agenda_today()}
          </button>
          <button
            className="iconbtn flip"
            type="button"
            aria-label={m.agenda_next()}
            disabled={days.at(-1)! >= today}
            onClick={() => goTo(1)}
          >
            <Icon name="i-back" />
          </button>
          <b className="cal-when">
            {span === 'week'
              ? `${label(days[0]!, { day: 'numeric', month: 'short' })} – ${label(days[6]!, { day: 'numeric', month: 'short', year: 'numeric' })}`
              : label(anchor, { month: 'long', year: 'numeric' })}
          </b>
          <div className="sp" />
          <div className="seg" role="group" aria-label={m.track_span()}>
            {(['week', 'month'] as const).map((s) => (
              <button
                key={s}
                type="button"
                className={span === s ? 'on' : ''}
                aria-pressed={span === s}
                onClick={() => setSpan(s)}
              >
                {s === 'week' ? m.track_week() : m.track_month()}
              </button>
            ))}
          </div>
        </div>
      )}
      {rows.length ? (
        <div className="tk-scroll">
          <div className="tk-g" style={{ ['--days' as string]: days.length }}>
            <div className="tk-r tk-h" aria-hidden="true">
              <span className="tk-n" />
              {days.map((d) => (
                <span key={d} className={d === today ? 'tk-d now' : 'tk-d'}>
                  {span === 'week' ? <small>{label(d, { weekday: 'short' })}</small> : null}
                  <b className="num">{Number(d.slice(8))}</b>
                </span>
              ))}
              <span className="tk-t" />
            </div>
            {rows.slice(0, MAX_ROWS).map((row) => {
              const n = daysDone(row);
              const perWeek = span === 'week' ? row.perWeek : null;
              return (
                <div className="tk-r" key={row.value} role="group" aria-label={row.title}>
                  <span className="tk-n">
                    {row.entry ? (
                      <button type="button" onClick={() => open(row.entry!)}>
                        {row.title}
                      </button>
                    ) : (
                      row.title
                    )}
                  </span>
                  {days.map((d) => cell(row, d))}
                  <span className={`tk-t num${perWeek && n >= perWeek ? ' full' : ''}`}>
                    {perWeek ? m.track_done_of({ done: n, of: perWeek }) : n}
                    {perWeek && n >= perWeek ? <Icon name="i-check" /> : null}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="empty">{rowType && writes ? m.track_empty() : m.track_empty_rows()}</p>
      )}
      {picked ? (
        <TickPanel
          key={`${picked.row.value}|${picked.day}`}
          title={`${picked.row.title} · ${formatDate(picked.day)}`}
          unit={amount?.kind === 'number' ? amount.unit : undefined}
          asks={Boolean(amount)}
          entries={(marks.get(picked.row.value)?.get(picked.day)?.done ?? []).flatMap(
            (id) => logged.find((e) => e.id === id) ?? [],
          )}
          amountOf={(e) => (track.amount ? e.values[track.amount] : undefined)}
          onTick={(n) => void tick(picked.row, picked.day, n)}
          onUntick={(id) => void untick(picked.row, picked.day, id)}
          onOpen={open}
          onClose={() => setPicked(null)}
        />
      ) : null}
      {rowType && writes && !compact ? <AddRow type={rowType} /> : null}
    </div>
  );
}

/** A number to write, and what was already done that day. */
function TickPanel({
  title,
  unit,
  asks,
  entries,
  amountOf,
  onTick,
  onUntick,
  onOpen,
  onClose,
}: Readonly<{
  title: string;
  unit: string | undefined;
  asks: boolean;
  entries: Entry[];
  amountOf: (e: Entry) => unknown;
  onTick: (n?: number) => void;
  onUntick: (id: string) => void;
  onOpen: (id: string) => void;
  onClose: () => void;
}>) {
  const [text, setText] = useState('');
  const n = Number(text.replace(',', '.'));
  const sound = !text.trim() || Number.isFinite(n);
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (sound) onTick(text.trim() ? n : undefined);
  };
  return (
    <section className="tk-p" aria-label={title}>
      <div className="ch-picked-h">
        <b>{title}</b>
        <button className="iconbtn" type="button" aria-label={m.close()} onClick={onClose}>
          <Icon name="i-x" />
        </button>
      </div>
      {entries.map((e) => {
        const value = amountOf(e);
        return (
          <div className="tk-e" key={e.id}>
            <span>
              {typeof value === 'number' ? (
                <b className="num">
                  {formatNumber(value)} {unit}
                </b>
              ) : (
                titleOf(e)
              )}
            </span>
            <button className="btn sm ghost" type="button" onClick={() => onOpen(e.id)}>
              {m.track_open_entry()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => onUntick(e.id)}>
              {m.track_untick()}
            </button>
          </div>
        );
      })}
      <form onSubmit={send}>
        {asks ? (
          <label>
            <span>{m.track_how_much()}</span>
            <input
              className="finp"
              inputMode="decimal"
              autoFocus
              value={text}
              aria-invalid={!sound}
              onChange={(e) => setText(e.target.value)}
            />
            {unit ? <span className="muted">{unit}</span> : null}
          </label>
        ) : null}
        <button className="btn sm pri" type="submit" disabled={!sound}>
          <Icon name="i-check" />
          {entries.length ? m.track_again() : m.track_done()}
        </button>
      </form>
    </section>
  );
}

function AddRow({ type }: Readonly<{ type: Type }>) {
  const { submit } = useConsole();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  if (needsForm(type))
    return (
      <Link
        className="btn sm ghost tk-add"
        to="."
        search={(p: Record<string, unknown>) => ({ ...p, add: type.id, e: undefined })}
      >
        <Icon name="i-plus" />
        {m.track_add({ type: type.name })}
      </Link>
    );
  return (
    <form
      className="tk-add"
      onSubmit={async (event) => {
        event.preventDefault();
        const title = name.trim();
        if (!title) return;
        setBusy(true);
        const change = await submit(
          { ops: [{ op: 'entry.create', type: type.id, values: { title } }] },
          m.linked_added({ title }),
        );
        setBusy(false);
        if (change) setName('');
      }}
    >
      <Icon name="i-plus" />
      <input
        value={name}
        maxLength={200}
        readOnly={busy}
        aria-label={m.track_add({ type: type.name })}
        placeholder={m.track_add({ type: type.name })}
        enterKeyHint="done"
        onChange={(e) => setName(e.target.value)}
      />
      {name.trim() ? (
        <button className="btn sm" type="submit" disabled={busy}>
          {m.add()}
        </button>
      ) : null}
    </form>
  );
}
