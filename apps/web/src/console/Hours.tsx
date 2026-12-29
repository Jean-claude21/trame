import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';

/** Six moments of a day at most, as the server keeps them. */
const MOST = 6;

/** The hours of a routine (spec 083), one or several, `HH:MM`. Each is kept once it is left. */
export function Hours({
  hours,
  onChange,
  disabled = false,
  only = false,
}: Readonly<{
  hours: string[];
  onChange: (hours: string[]) => void;
  disabled?: boolean;
  /** One hour and no more. */
  only?: boolean;
}>) {
  const settle = (next: string[]) => onChange([...new Set(next)].sort());
  function add() {
    // Four hours after the last one, or the first free hour of the day.
    const last = Number(hours.at(-1)?.slice(0, 2) ?? 4);
    const all = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);
    const free = all.filter((h) => !hours.includes(h));
    settle([
      ...hours,
      free.find((h) => h === all[last + 4]) ?? free.find((h) => h >= '08') ?? free[0]!,
    ]);
  }
  return (
    <span className="hours" role="group" aria-label={m.routine_hour()}>
      {hours.map((hour, i) => (
        <span key={hour}>
          <input
            className="finp"
            type="time"
            step={60}
            required
            aria-label={m.hours_one({ n: i + 1 })}
            defaultValue={hour}
            disabled={disabled}
            onBlur={(e) => {
              if (e.target.value && e.target.value !== hour)
                settle(hours.map((h) => (h === hour ? e.target.value : h)));
            }}
          />
          {hours.length > 1 ? (
            <button
              className="iconbtn"
              type="button"
              disabled={disabled}
              aria-label={m.hours_remove({ hour })}
              title={m.hours_remove({ hour })}
              onClick={() => onChange(hours.filter((h) => h !== hour))}
            >
              <Icon name="i-x" />
            </button>
          ) : null}
        </span>
      ))}
      {!only && hours.length < MOST ? (
        <button className="btn sm ghost" type="button" disabled={disabled} onClick={add}>
          <Icon name="i-plus" />
          {m.hours_add()}
        </button>
      ) : null}
    </span>
  );
}
