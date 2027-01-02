import { chartOf, chartProblem, inWhole, leftUnder, plannedOf } from '@trame/contracts';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { fieldOf, wholeText } from './chartText.ts';
import type { Entry, Structure, View } from '@/shared/data/shapes.ts';
import { longDay } from '@/shared/words/format.ts';
import { iso } from '@/shared/words/time.ts';
import * as m from '@/paraglide/messages.js';

/** Where a topic stands, in one sentence (spec 138): what is left under the limit it was given. */
export function TopicSay({
  views,
  entries,
  structure,
}: Readonly<{ views: View[]; entries: Entry[]; structure: Structure }>) {
  const chart = views
    .flatMap((v) => [
      ...(v.layout.chart ? [v.layout.chart] : []),
      ...(v.layout.blocks ?? []).flatMap((b) => ('chart' in b ? [b.chart] : [])),
    ])
    .find((c) => c.form === 'progress' && c.limit);
  const type = structure.types.find((t) => t.id === chart?.type);
  if (!chart || !type || chartProblem(type.fields, chart)) return null;
  const today = iso(new Date());
  const of = (id: string) => entries.filter((e) => e.typeId === id);
  const data = chartOf(chart, type.fields, of(type.id), today);
  if (data.currencies.length || !data.span) return null;
  const from = structure.types.find((t) => t.id === chart.planned?.type);
  const ahead =
    chart.planned && from
      ? plannedOf(chart.planned, from.fields, of(from.id), today, data.span.to)
      : null;
  const exact = leftUnder(chart, data.total.n ?? 0, ahead?.n ?? 0, today);
  const measured = fieldOf(type, chart.measure.field);
  const left = measured?.kind === 'money' ? inWhole(exact, chart.target ?? 0) : exact;
  const say = (n: number) => `\u0001${wholeText(measured, n)}\u0001`;
  const end = longDay(left.end);
  const said = left.over
    ? m.topic_over({ over: say(left.over), end })
    : m.topic_left({ left: say(left.free), end, day: say(Math.floor(left.perDay)) });
  return (
    <p className="lede stands">
      <OnDevice>
        {/* Each amount stands between two marks: one part out of two is one. */}
        {said.split('\u0001').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}
      </OnDevice>
    </p>
  );
}
