import { spanDates, type Span } from '@trame/contracts';
import type { Type } from '@/shared/data/shapes.ts';
import * as m from '@/paraglide/messages.js';

/** The two dates of a timeline (spec 044), per collection: found by Trame, changed here when wrong. */
export function SpanFields({
  types,
  spans,
  onChange,
}: Readonly<{
  types: Type[];
  spans: Record<string, Span>;
  onChange: (spans: Record<string, Span>) => void;
}>) {
  const set = types.flatMap((type) => {
    const dates = type.fields.filter((f) => f.kind === 'date');
    const span = spanDates(type.fields, spans[type.id]);
    // A single date leaves nothing to choose.
    if (!span || dates.length < 2) return [];
    return [{ type, dates, span }];
  });
  if (!set.length) return null;
  return (
    <details className="more-opts">
      <summary>{m.chart_more()}</summary>
      {set.map(({ type, dates, span }) => (
        <fieldset key={type.id} className="tl-set">
          {types.length > 1 ? <legend>{type.name}</legend> : null}
          <label className="field">
            <span>{m.timeline_start()}</span>
            <select
              className="finp"
              value={span.start}
              onChange={(e) =>
                onChange({
                  ...spans,
                  [type.id]: {
                    start: e.target.value,
                    ...(span.end && span.end !== e.target.value ? { end: span.end } : {}),
                  },
                })
              }
            >
              {dates.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{m.timeline_end()}</span>
            <select
              className="finp"
              value={span.end ?? ''}
              onChange={(e) =>
                onChange({
                  ...spans,
                  [type.id]: {
                    start: span.start,
                    ...(e.target.value ? { end: e.target.value } : {}),
                  },
                })
              }
            >
              <option value="">{m.timeline_no_end()}</option>
              {dates
                .filter((f) => f.key !== span.start)
                .map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
            </select>
          </label>
        </fieldset>
      ))}
    </details>
  );
}
