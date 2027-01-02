import type { Field } from '@/shared/data/shapes.ts';
import { formatWhen } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

/** A day of a template (spec 037): none, the day it is used, some days around it, or a fixed one. */
interface Day {
  mode: 'none' | 'same' | 'after' | 'before' | 'fixed';
  days: number;
  /** A fixed date, `YYYY-MM-DD`. */
  date: string;
  time: string;
}

export function readDay(value: string): Day {
  const [day = '', time = ''] = value.split('T');
  const said = /^today([+-]\d+)?$/.exec(day);
  if (!said) return { mode: day ? 'fixed' : 'none', days: 1, date: day, time };
  const days = Number(said[1] ?? 0);
  return {
    mode: days === 0 ? 'same' : said[1]!.startsWith('-') ? 'before' : 'after',
    days: Math.abs(days) || 1,
    date: '',
    time,
  };
}

export function writeDay({ mode, days, date, time }: Day, timed: boolean): string {
  const hour = timed ? `T${time || '09:00'}` : '';
  switch (mode) {
    case 'none':
      return '';
    case 'fixed':
      return date ? `${date}${hour}` : '';
    case 'same':
      return `today${hour}`;
    default:
      return `today${mode === 'after' ? '+' : '-'}${days}${hour}`;
  }
}

/** A template's date in words: « le jour même », « 5 jours après », or the date itself. */
export function dayText(value: string): string {
  return value
    .split('/')
    .map((part) => {
      const { mode, days, time } = readDay(part);
      if (mode === 'fixed') return formatWhen(part);
      const said =
        mode === 'same'
          ? m.day_same()
          : mode === 'after'
            ? m.day_after_n({ count: days })
            : m.day_before_n({ count: days });
      return time ? `${said} ${time}` : said;
    })
    .join(' → ');
}

function OneDay({
  label,
  value,
  timed,
  onChange,
}: Readonly<{ label: string; value: string; timed: boolean; onChange: (v: string) => void }>) {
  const day = readDay(value);
  const set = (patch: Partial<Day>) => {
    const next = { ...day, ...patch };
    // A fixed date starts today, so the choice shows at once.
    if (next.mode === 'fixed' && !next.date) next.date = new Date().toISOString().slice(0, 10);
    onChange(writeDay(next, timed));
  };
  return (
    <span className="date-in day-in">
      <select
        className="finp"
        aria-label={label}
        value={day.mode}
        onChange={(e) => set({ mode: e.target.value as Day['mode'] })}
      >
        <option value="none">—</option>
        <option value="same">{m.day_same()}</option>
        <option value="after">{m.day_after()}</option>
        <option value="before">{m.day_before()}</option>
        <option value="fixed">{m.day_fixed()}</option>
      </select>
      {day.mode === 'after' || day.mode === 'before' ? (
        <input
          className="finp num"
          type="number"
          min={1}
          max={999}
          aria-label={m.day_count()}
          value={day.days}
          onChange={(e) =>
            set({ days: Math.min(999, Math.max(1, Math.round(Number(e.target.value)) || 1)) })
          }
        />
      ) : null}
      {day.mode === 'fixed' ? (
        <input
          className="finp"
          type="date"
          aria-label={label}
          value={day.date}
          onChange={(e) => set({ date: e.target.value })}
        />
      ) : null}
      {timed && day.mode !== 'none' ? (
        <input
          className="finp"
          type="time"
          aria-label={m.routine_hour()}
          value={day.time || '09:00'}
          onChange={(e) => set({ time: e.target.value })}
        />
      ) : null}
    </span>
  );
}

/** A date of a template: counted from the day it is used, with its end when the field has one. */
export function DayInput({
  field,
  value,
  onChange,
}: Readonly<{
  field: Extract<Field, { kind: 'date' }>;
  value: string;
  onChange: (v: string) => void;
}>) {
  const [start = '', end = ''] = value.split('/');
  const join = (a: string, b: string) => (a && b ? `${a}/${b}` : a);
  const timed = Boolean(field.time);
  if (!field.end)
    return <OneDay label={field.label} value={start} timed={timed} onChange={onChange} />;
  return (
    <span className="day-range">
      <OneDay
        label={m.date_start()}
        value={start}
        timed={timed}
        onChange={(v) => onChange(join(v, end))}
      />
      <span className="muted">{m.date_to()}</span>
      <OneDay
        label={m.date_end()}
        value={end}
        timed={timed}
        onChange={(v) => onChange(join(start, v))}
      />
    </span>
  );
}
