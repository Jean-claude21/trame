import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { useOnlyOne } from './onlyOne.ts';
import { formatMoment, isWay, throughWays, timeText, waysIn } from '@/shared/words/routines.ts';
import { Ways } from '@/shared/ui/Ways.tsx';
import * as m from '@/paraglide/messages.js';

/** The one message of the morning (spec 075): the person's, whichever space it was set in. */
export function Morning() {
  const { mine, busy, on, locked, update, create, now } = useOnlyOne('/v1/me/morning');
  if (mine === undefined) return null;
  const time = mine && 'hour' in mine.when ? timeText(mine.when.hour, mine.when.minute) : '';
  return (
    <section className="blk tidy first">
      <div className="tidy-h">
        <div>
          <b id="morning">{m.morning_title()}</b>
          <small>{m.morning_hint()}</small>
        </div>
        <button
          className={`sw${on ? '' : ' off'}`}
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="morning"
          disabled={locked}
          onClick={() =>
            void (mine
              ? update({ paused: on }, on ? m.morning_off() : m.morning_on())
              : create(
                  { when: { kind: 'daily', hour: 7, minute: 30 }, what: { kind: 'morning' } },
                  m.morning_on(),
                ))
          }
        />
      </div>
      {mine && on ? (
        <>
          <div className="tidy-set">
            <label>
              <span>{m.tidy_hour()}</span>
              <input
                key={time}
                className="finp"
                type="time"
                defaultValue={time}
                disabled={busy}
                onBlur={(e) => {
                  const [hour, minute] = e.target.value.split(':').map(Number);
                  if (e.target.value && e.target.value !== time)
                    void update({ when: { ...mine.when, hour, minute } }, m.toast_saved());
                }}
              />
            </label>
          </div>
          <Ways
            label={m.morning_where()}
            ways={waysIn(mine).filter(isWay)}
            disabled={busy}
            onChange={(ways) => void update(throughWays(mine, ways), m.toast_saved())}
          />
          <div className="tidy-now">
            <small>
              <OnDevice>
                {mine.nextRunAt ? m.morning_next({ when: formatMoment(mine.nextRunAt) }) : null}
              </OnDevice>
            </small>
            <button
              className="btn sm"
              type="button"
              disabled={busy}
              onClick={() => void now({ sent: m.morning_sent(), nothing: m.morning_nothing() })}
            >
              {m.morning_try()}
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
