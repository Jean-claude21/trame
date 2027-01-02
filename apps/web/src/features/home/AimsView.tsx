import { useId, useState } from 'react';
import { Link } from '@tanstack/react-router';
import type { AimedAt, Worn } from '@trame/contracts';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { Change } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { dayIn, progressText, ringText, type Day } from './day.ts';
import { formatDateShown, formatNumber } from '@/shared/words/format.ts';
import { Ring } from '@/shared/ui/Ring.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** The one question of an empty start: an answer makes the aim, its lists and a first step. */
export function AskAim({ first }: Readonly<{ first?: boolean }>) {
  const { space, refresh, toast } = useConsole();
  const id = useId();
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  async function start() {
    if (!words.trim()) return;
    setBusy(true);
    try {
      const { change } = await call<{ change: Change }>('POST', '/v1/me/day/start', {
        space: space.id,
        words: words.trim(),
        today: dayIn(0),
      });
      setWords('');
      await refresh();
      if (change.state === 'applied') toast(m.aim_made(), { undo: change.id });
      else toast(m.toast_proposed());
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className={`askaim${first ? ' first' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        void start();
      }}
    >
      <label htmlFor={id}>{first ? m.aim_question() : m.aim_another()}</label>
      <div>
        <input
          id={id}
          value={words}
          maxLength={500}
          disabled={busy}
          placeholder={m.aim_example()}
          onChange={(e) => setWords(e.target.value)}
        />
        <button className="btn pri" type="submit" disabled={busy || !words.trim()}>
          {busy ? m.aim_making() : m.aim_start()}
        </button>
      </div>
      {first ? <small>{m.aim_question_hint()}</small> : null}
    </form>
  );
}

const formatShare = (share: number) => formatNumber(Math.round(share * 100), { unit: '%' });

/** Long figures are written smaller, never cut. */
function Figure({ now, target }: Readonly<{ now: string; target: string }>) {
  return (
    <span className={`fig${now.length > 9 ? ' longer' : now.length > 6 ? ' long' : ''}`}>
      <b>{now}</b>
      <small>{target}</small>
    </span>
  );
}

function AimRow({ of, look }: Readonly<{ of: AimedAt; look?: Worn | undefined }>) {
  const talk = useTalk();
  const { progress, next } = of;
  // Every step so far is done: that does not say it is reached.
  const share =
    progress && progress.share !== null && (progress.by === 'figure' || progress.share < 1)
      ? progress.share
      : null;
  const say = (text: string) => {
    talk.setOpen(true);
    void talk.send(text);
  };
  return (
    <li className="aim">
      <Ring
        share={share}
        hue={look?.hue}
        label={progress ? progressText(progress) : m.aim_no_measure()}
      >
        {progress ? (
          <Figure {...ringText(progress)} />
        ) : (
          <Icon name={look?.icon ? `t-${look.icon}` : 'i-pen'} />
        )}
      </Ring>
      <div className="body">
        <div className="aim-h">
          <b>
            <Link to="/s/$space" params={{ space: of.spaceId }} search={{ e: of.id }}>
              {of.title}
            </Link>
          </b>
          {of.on ? (
            <span>
              {of.days! < 0
                ? m.aim_passed({ when: formatDateShown(of.on, 'relative') })
                : formatDateShown(of.on, 'relative')}
            </span>
          ) : null}
        </div>
        {progress ? (
          <p className="aim-p">
            {share === null ? progressText(progress) : formatShare(share)}
            {progress.by === 'figure' && progress.reached ? ` · ${m.aim_reached()}` : ''}
          </p>
        ) : (
          <p className="aim-n">
            {m.aim_no_measure()}{' '}
            {talk.available ? (
              <button
                className="lk"
                type="button"
                onClick={() => say(m.aim_measure_say({ title: of.title }))}
              >
                {m.aim_measure()}
              </button>
            ) : null}
          </p>
        )}
        <p className="aim-s">
          {next ? (
            <>
              {m.aim_next()}{' '}
              <Link to="/s/$space" params={{ space: of.spaceId }} search={{ e: next.id }}>
                {next.title}
              </Link>
            </>
          ) : talk.available ? (
            <button
              className="lk"
              type="button"
              onClick={() => say(m.aim_step_say({ title: of.title }))}
            >
              {m.aim_step()}
            </button>
          ) : null}
        </p>
      </div>
    </li>
  );
}

/** What the person wants to reach, and how far each is (spec 106). */
export function Aims({ day }: Readonly<{ day: Day }>) {
  const [all, setAll] = useState(false);
  if (!day.aims.length)
    return (
      <>
        <AskAim first />
        {day.reached ? (
          <p className="foot-line">{m.aim_reached_count({ count: day.reached })}</p>
        ) : null}
      </>
    );
  const shown = all ? day.aims : day.aims.slice(0, 8);
  return (
    <>
      <ul className="aims">
        {shown.map((g) => (
          <AimRow key={g.id} of={g} look={day.looks[g.typeId]} />
        ))}
      </ul>
      {shown.length < day.aims.length ? (
        <button className="btn sm ghost more" type="button" onClick={() => setAll(true)}>
          {m.day_more({ count: day.aims.length - shown.length })}
          <Icon name="i-down" />
        </button>
      ) : null}
      <AskAim />
      {day.reached ? (
        <p className="foot-line">{m.aim_reached_count({ count: day.reached })}</p>
      ) : null}
    </>
  );
}
