import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { clocksOf } from '@trame/contracts';
import { Icon } from '@trame/design';
import type { RoutineWhat } from '@/shared/data/routineShapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Hours } from '@/shared/ui/Hours.tsx';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { useOnlyOne } from './onlyOne.ts';
import { formatMoment, fromClocks, isWay, throughWays, waysIn } from '@/shared/words/routines.ts';
import { toolLogo, useTools } from '@/shared/data/tools.ts';
import { Ways } from '@/shared/ui/Ways.tsx';
import * as m from '@/paraglide/messages.js';

const PATH = '/v1/me/ideas/routine';
const START = { when: { kind: 'daily', hour: 8, minute: 0 }, what: { kind: 'ideas' } } as const;

/** What Trame proposes by itself (spec 083): when, from what, what counts, and where it says it. */
export function IdeasRoutine() {
  const { space, revision } = useConsole();
  const { mine, busy, on, locked, update, create, now } = useOnlyOne(PATH);
  const tools = useTools(revision);
  const [text, setText] = useState<string | null>(null);
  if (mine === undefined) return null;
  const what = mine?.what.kind === 'ideas' ? mine.what : { kind: 'ideas' as const };
  const open = (tools?.tools ?? []).filter((t) => t.state === 'connected' && !t.paused);
  const save = (next: Partial<Extract<RoutineWhat, { kind: 'ideas' }>>) => {
    const { tools: among, text: said } = { ...what, ...next };
    return update(
      {
        what: {
          kind: 'ideas',
          ...(among ? { tools: among } : {}),
          ...(said ? { text: said } : {}),
        },
      },
      m.toast_saved(),
    );
  };
  // All of them ticked means those connected later too.
  const read = (id: string) => what.tools?.includes(id) ?? true;
  const pick = (id: string) => {
    const next = open.map((t) => t.id).filter((t) => (t === id ? !read(t) : read(t)));
    void save({ tools: next.length === open.length ? undefined : next });
  };
  return (
    <section className="blk tidy first" id="ideas">
      <div className="tidy-h">
        <div>
          <b id="ideas-on">{m.ideas_title()}</b>
          <small>{m.ideas_hint()}</small>
        </div>
        <button
          className={`sw${on ? '' : ' off'}`}
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="ideas-on"
          disabled={locked}
          onClick={() =>
            void (mine
              ? update({ paused: on }, on ? m.ideas_off() : m.ideas_on())
              : create(START, m.ideas_on()))
          }
        />
      </div>
      {mine && on && mine.when.kind !== 'moments' && mine.when.kind !== 'event' ? (
        <>
          <div className="tidy-set">
            <div className="field">
              <span>{m.ideas_when()}</span>
              <Hours
                hours={clocksOf(mine.when)}
                disabled={busy}
                onChange={(hours) =>
                  void update({ when: { ...mine.when, ...fromClocks(hours) } }, m.toast_saved())
                }
              />
            </div>
          </div>
          <div className="field ways">
            <span id="ideas-from">{m.ideas_from()}</span>
            {open.length ? (
              <span className="choices" role="group" aria-labelledby="ideas-from">
                {open.map((t) => (
                  <label className="check" key={t.id}>
                    <input
                      type="checkbox"
                      checked={read(t.id)}
                      disabled={busy}
                      onChange={() => pick(t.id)}
                    />
                    <Icon name={toolLogo(t.preset)} />
                    {t.name}
                  </label>
                ))}
              </span>
            ) : null}
            <small className="muted">
              {open.length ? m.ideas_from_hint() : m.ideas_from_none()}{' '}
              {open.length ? null : (
                <Link
                  to="/s/$space/settings"
                  params={{ space: space.id }}
                  search={{ tab: 'services' }}
                >
                  {m.ideas_connect()}
                </Link>
              )}
            </small>
          </div>
          <label className="field ideas-text">
            <span>{m.ideas_text()}</span>
            <textarea
              className="finp"
              rows={2}
              maxLength={600}
              placeholder={m.ideas_text_hint()}
              disabled={busy}
              value={text ?? what.text ?? ''}
              onChange={(e) => setText(e.target.value)}
              onBlur={() => {
                if (text !== null && text.trim() !== (what.text ?? ''))
                  void save({ text: text.trim() }).then(() => setText(null));
              }}
            />
            <small className="muted">
              <Link to="/s/$space/skills" params={{ space: space.id }} search={{ k: 'ideas' }}>
                {m.ideas_skill()}
              </Link>
            </small>
          </label>
          <Ways
            label={m.morning_where()}
            ways={waysIn(mine).filter(isWay)}
            disabled={busy}
            onChange={(ways) => void update(throughWays(mine, ways), m.toast_saved())}
          />
          <div className="tidy-now">
            <small aria-live="polite">
              <OnDevice>
                {busy && mine.lastState === 'running'
                  ? m.ideas_looking()
                  : mine.nextRunAt
                    ? m.ideas_next({ when: formatMoment(mine.nextRunAt) })
                    : null}
              </OnDevice>
            </small>
            <button
              className="btn sm"
              type="button"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void now({ sent: m.ideas_sent(), nothing: m.ideas_nothing() })}
            >
              {busy ? m.ideas_looking() : m.ideas_try()}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}

/** Beside the services, once one is connected: what they can bring by themselves, in one touch. */
export function IdeasOffer() {
  const { space } = useConsole();
  const navigate = useNavigate();
  const { mine, locked, create } = useOnlyOne(PATH);
  if (mine !== null) return null;
  return (
    <div className="blk ideas-offer">
      <div>
        <b>{m.ideas_offer()}</b>
        <small>{m.ideas_offer_hint()}</small>
      </div>
      <button
        className="btn sm pri"
        type="button"
        disabled={locked}
        onClick={() =>
          void create(START, m.ideas_on()).then((done) => {
            if (done)
              void navigate({
                to: '/s/$space/settings',
                params: { space: space.id },
                search: { tab: 'routines' },
              });
          })
        }
      >
        {m.ideas_offer_on()}
      </button>
    </div>
  );
}
