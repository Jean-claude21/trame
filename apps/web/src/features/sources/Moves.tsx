import { useEffect, useState } from 'react';
import { call } from '@/shared/data/api.ts';
import { failure } from '@/shared/data/context.tsx';
import { formatAmount, formatDay } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';
import type { Place } from './places.ts';

interface Detail {
  key: string;
  label: string;
  kind: string;
  settings?: { currency?: string };
}
interface Look {
  details: Detail[];
  items: { id: string; values: Record<string, unknown> }[];
}

/** The latest of a place, by day: read there, shown here, kept nowhere. */
export function Moves({
  tool,
  place,
  few,
}: Readonly<{ tool: string; place: Place; few?: boolean }>) {
  const [look, setLook] = useState<Look | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let here = true;
    call<Look>('GET', `/v1/me/sources/${tool}/look?place=${encodeURIComponent(place.id)}`).then(
      (r) => here && setLook(r),
      (error: unknown) => here && setWrong(failure(error)),
    );
    return () => {
      here = false;
    };
  }, [tool, place.id]);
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
  const sorted = [...look.items].sort((a, b) =>
    String(b.values[date] ?? '').localeCompare(String(a.values[date] ?? '')),
  );
  const shown = all ? sorted : sorted.slice(0, few ? 5 : 20);
  const days = [...new Set(shown.map((i) => String(i.values[date] ?? '').slice(0, 10)))];
  if (!sorted.length) return <p className="muted">{m.source_empty()}</p>;
  return (
    <div className="moves">
      {days.map((day) => (
        <section key={day}>
          {day ? <h4>{formatDay(`${day}T12:00:00`)}</h4> : null}
          <ul>
            {shown
              .filter((i) => String(i.values[date] ?? '').slice(0, 10) === day)
              .map((i) => {
                const value = Number(figure ? i.values[figure.key] : 0);
                return (
                  <li key={i.id}>
                    <span>
                      {String(i.values.title || m.source_untitled())}
                      {i.values.waiting ? <small>{m.source_waiting()}</small> : null}
                    </span>
                    {figure ? (
                      <b className={value > 0 ? 'in' : undefined}>
                        {formatAmount(
                          {
                            amount: String(value),
                            currency: figure.settings?.currency ?? place.figure?.unit ?? 'EUR',
                          },
                          { signed: true },
                        )}
                      </b>
                    ) : null}
                  </li>
                );
              })}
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
