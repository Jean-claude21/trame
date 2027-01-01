import { useId, useState } from 'react';
import { Link } from '@tanstack/react-router';
import type { Doable } from '@trame/contracts';
import { Icon } from '@trame/design';
import { call, type Change } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { dayIn, reasonText, spanText, type Day, type First } from './day.ts';
import { formatDateShown } from './format.ts';
import { useTalk } from './talk.ts';
import * as m from '@/paraglide/messages.js';

/** One gesture on a thing of the day, written in its own list and undone from the message. */
function useGesture() {
  const { refresh, toast } = useConsole();
  const [busy, setBusy] = useState(false);
  async function act(
    thing: Pick<Doable, 'id' | 'spaceId'>,
    said: string,
    write: () => Promise<Change>,
  ) {
    setBusy(true);
    try {
      const change = await write();
      await refresh();
      if (change.state === 'applied') toast(said, { undo: change.id, undoIn: thing.spaceId });
      else toast(m.toast_proposed());
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    done: (t: Pick<Doable, 'id' | 'spaceId'>, said: string = m.day_done_said()) =>
      act(t, said, () => call<Change>('POST', `/v1/me/day/${t.id}`, { answer: 'done' })),
    later: (t: Doable, on: string) =>
      act(t, m.day_later_said({ when: formatDateShown(on, 'relative') }), () =>
        call<Change>('POST', `/v1/me/day/${t.id}`, { answer: 'later', on }),
      ),
    drop: (t: Doable) =>
      act(t, m.day_drop_said(), () =>
        call<Change>('POST', `/v1/spaces/${t.spaceId}/changes`, {
          via: 'console',
          ops: [{ op: 'entry.delete', entry: t.id }],
        }),
      ),
  };
}

/** The name of a thing opens its own entry, in its own space. */
function Name({ of }: Readonly<{ of: Pick<Doable, 'id' | 'spaceId' | 'title'> }>) {
  return (
    <Link to="/s/$space" params={{ space: of.spaceId }} search={{ e: of.id }}>
      {of.title}
    </Link>
  );
}

function Tick({ of, big }: Readonly<{ of: Doable; big?: boolean }>) {
  const { busy, done } = useGesture();
  return (
    <button
      className={`dtick${big ? ' big' : ''}`}
      type="button"
      disabled={busy}
      aria-label={m.day_tick({ title: of.title })}
      onClick={() => void done(of)}
    >
      <Icon name="i-tick" />
    </button>
  );
}

/** Another day: tomorrow in one press, any other in two. */
function Later({ of }: Readonly<{ of: Doable }>) {
  const { busy, later } = useGesture();
  const id = useId();
  const [open, setOpen] = useState(false);
  if (!of.date) return null;
  return open ? (
    <span className="dpick">
      <label className="sr" htmlFor={id}>
        {m.day_which()}
      </label>
      <input
        id={id}
        type="date"
        min={dayIn(0)}
        autoFocus
        disabled={busy}
        onChange={(e) => {
          if (/^20\d\d-/.test(e.target.value)) void later(of, e.target.value);
        }}
      />
    </span>
  ) : (
    <>
      <button
        className="btn sm"
        type="button"
        disabled={busy}
        onClick={() => void later(of, dayIn(1))}
      >
        {m.day_tomorrow()}
      </button>
      <button className="btn sm ghost" type="button" onClick={() => setOpen(true)}>
        {m.day_other()}
      </button>
    </>
  );
}

function Priority({ of, first }: Readonly<{ of: First; first: boolean }>) {
  const talk = useTalk();
  const { busy, drop } = useGesture();
  const say = (text: string) => {
    talk.setOpen(true);
    void talk.send(text);
  };
  const stuck = of.reasons.some((r) => r.code === 'pushed');
  const helps = talk.available && of.who && of.who !== 'you';
  return (
    <li className={`prio${first ? ' first' : ''}`}>
      <Tick of={of} big />
      <div className="body">
        <b>
          <Name of={of} />
        </b>
        <p>
          {of.at ? <span className="num">{of.at} · </span> : null}
          {of.reasons.map(reasonText).join(' · ')}
        </p>
        {helps ? (
          <p className="phow">
            <Icon name="i-bot" />
            {of.who === 'trame' ? m.day_trame({ how: of.how }) : m.day_both({ how: of.how })}
          </p>
        ) : null}
        {stuck ? <p>{m.day_stuck()}</p> : null}
        <div className="acts">
          {helps ? (
            <button
              className="btn sm pri"
              type="button"
              onClick={() =>
                say(
                  of.who === 'trame'
                    ? m.day_trame_say({ title: of.title })
                    : m.day_both_say({ title: of.title }),
                )
              }
            >
              {of.who === 'trame' ? m.day_trame_go() : m.day_both_go()}
            </button>
          ) : null}
          {stuck && talk.available ? (
            <button
              className="btn sm"
              type="button"
              onClick={() => say(m.day_cut_say({ title: of.title }))}
            >
              {m.day_cut()}
            </button>
          ) : null}
          <Later of={of} />
          {stuck ? (
            <button
              className="btn sm ghost"
              type="button"
              disabled={busy}
              onClick={() => void drop(of)}
            >
              {m.day_drop()}
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

const when = (t: Doable) =>
  t.days === null
    ? t.list
    : `${t.days < 0 ? m.day_since({ when: formatDateShown(t.on!, 'relative') }) : formatDateShown(t.on!, 'relative')}${t.at ? ` ${t.at}` : ''} · ${t.list}`;

function Rest({ title, things }: Readonly<{ title: string; things: Doable[] }>) {
  const [all, setAll] = useState(false);
  if (!things.length) return null;
  const shown = all ? things : things.slice(0, 8);
  return (
    <details className="drest">
      <summary>
        {title}
        <span className="n">{things.length}</span>
        <Icon name="i-chev" />
      </summary>
      <ul>
        {shown.map((t) => (
          <li key={t.id}>
            <Tick of={t} />
            <div className="body">
              <b>
                <Name of={t} />
              </b>
              <small>{when(t)}</small>
            </div>
          </li>
        ))}
      </ul>
      {shown.length < things.length ? (
        <button className="btn sm ghost" type="button" onClick={() => setAll(true)}>
          {m.day_more({ count: things.length - shown.length })}
        </button>
      ) : null}
    </details>
  );
}

/** What matters today (spec 106): three things at most, the calendar, the rest folded. */
export function Today({ day }: Readonly<{ day: Day }>) {
  const { priorities, later, someday, events, free } = day;
  return (
    <>
      {priorities.length ? (
        <ol className="prios" aria-label={m.day_first()}>
          {priorities.map((t, i) => (
            <Priority key={t.id} of={t} first={i === 0} />
          ))}
        </ol>
      ) : (
        <p className="dcalm">{later.length || someday.length ? m.day_calm() : m.day_nothing()}</p>
      )}
      {events.length || free !== null ? (
        <section className="devents" aria-label={m.nav_agenda()}>
          {events.length ? (
            <ul>
              {events.map((e, i) => (
                <li key={i}>
                  <span className="num">{e.at ?? m.day_all_day()}</span>
                  {e.title}
                </li>
              ))}
            </ul>
          ) : null}
          {free !== null ? <p>{m.day_free({ span: spanText(free) })}</p> : null}
        </section>
      ) : null}
      <Rest title={m.day_dated()} things={later} />
      <Rest title={m.day_undated()} things={someday} />
    </>
  );
}
