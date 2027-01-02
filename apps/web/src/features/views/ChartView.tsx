import { useState, useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import {
  type ChartSettings,
  type Names,
  type Period,
  chartProblem,
  chartOf,
  plannedOf,
  periodSpan,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { type Type, type Entry, canShape } from '@/shared/data/shapes.ts';
import { fieldOf, FORM_NAME, measureName, pointText } from './chartText.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Legend } from './plots.tsx';
import { iso } from '@/shared/words/time.ts';
import { wornByOptions } from '@/shared/words/looks.tsx';
import {
  type Picked,
  type Drawn,
  colour,
  Figure,
  Progress,
  Bars,
  Days,
  Plotted,
  PickedList,
  Figures,
} from './ChartForms.tsx';

/**
 * A collection drawn (spec 042): the form its settings say, what is left out, the entries behind a
 * mark, and the figures in a table. `entries` are those its view keeps.
 */
export function ChartView({
  chart,
  type,
  entries,
  names,
  name,
  viewId,
  period,
}: Readonly<{
  chart: ChartSettings | undefined;
  type: Type | undefined;
  entries: Entry[];
  names: Names;
  name: string;
  viewId: string;
  period?: Period | undefined;
}>) {
  const { space, structure } = useConsole();
  const [picked, setPicked] = useState<Picked | null>(null);
  const today = iso(new Date());
  const sound = chart && type && !chartProblem(type.fields, chart);
  const mine = useMemo(() => entries.filter((e) => e.typeId === type?.id), [entries, type]);
  const data = useMemo(
    () =>
      sound
        ? chartOf(chart, type.fields, mine, today, {
            names,
            locale: getLocale(),
            period: period && periodSpan(period, today),
          })
        : null,
    [sound, chart, type, mine, today, names, period],
  );
  // What another list adds before the span ends (spec 138).
  const plan = chart?.planned;
  const from = plan && structure.types.find((t) => t.id === plan.type);
  const ahead =
    plan && from && data?.span
      ? plannedOf(
          plan,
          from.fields,
          entries.filter((e) => e.typeId === from.id),
          today,
          data.span.to,
        )
      : null;
  if (!data || !chart || !type)
    return (
      <div className="empty">
        <p>{m.chart_gone()}</p>
        {canShape(space) ? (
          <Link
            className="btn sm"
            to="."
            search={(p: Record<string, unknown>) => ({ ...p, add: `view:${viewId}`, e: undefined })}
          >
            <Icon name="i-pen" />
            {m.chart_fix()}
          </Link>
        ) : null}
      </div>
    );
  const measured = fieldOf(type, chart.measure.field);
  const by = fieldOf(type, chart.by?.field);
  const drawn: Drawn = { data, chart, type, measured, names, onPick: setPicked, period, ahead };
  const looks = by && wornByOptions(by, structure.looks);
  const single = chart.form === 'figure' || chart.form === 'progress';
  return (
    <figure
      className={`chart f-${chart.form}`}
      aria-label={m.chart_label({
        name,
        form: FORM_NAME[chart.form](),
        measure: measureName(chart, type),
      })}
    >
      {single ? null : (
        <div className="ch-top">
          <span className="muted ch-what">{measureName(chart, type)}</span>
          <Legend
            of={data.series.map((s, i) => ({
              name: s.folded
                ? m.chart_others({ count: s.folded })
                : pointText(fieldOf(type, chart.split)!, s, names),
              colour: colour(data, i),
            }))}
          />
        </div>
      )}
      {data.currencies.length ? (
        <p className="ch-note warnc">{m.chart_currencies({ list: data.currencies.join(', ') })}</p>
      ) : chart.form === 'figure' ? (
        <Figure {...drawn} />
      ) : chart.form === 'progress' ? (
        <Progress {...drawn} />
      ) : !data.points.length ? (
        <div className="empty">{m.chart_empty()}</div>
      ) : chart.form === 'bars' ? (
        <Bars {...drawn} by={by!} looks={looks} />
      ) : chart.form === 'days' ? (
        <Days {...drawn} />
      ) : (
        <Plotted {...drawn} by={by!} />
      )}
      {(
        [
          [data.undated, m.chart_undated],
          [data.before, m.chart_before],
        ] as const
      ).map(([ids, say]) =>
        ids.length ? (
          <button
            key={say.name}
            type="button"
            className="ch-note"
            onClick={() => setPicked({ name: say({ count: ids.length }), ids })}
          >
            {say({ count: ids.length })}
          </button>
        ) : null,
      )}
      {picked ? (
        <PickedList picked={picked} type={type} entries={entries} onClose={() => setPicked(null)} />
      ) : null}
      {!single && data.points.length && !data.currencies.length ? (
        <Figures {...drawn} by={by!} />
      ) : null}
    </figure>
  );
}
