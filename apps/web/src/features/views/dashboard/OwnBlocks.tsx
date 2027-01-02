import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  doneOption,
  summarize,
  type OwnBlock,
  type SummaryOp,
  type TableSettings,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import type { Entry, Field, Type } from '@/shared/data/shapes.ts';
import { daysUntil, formatDate, relative, titleOf } from '@/shared/words/format.ts';
import { openProps } from '@/shared/ui/press.ts';
import { SUMMARY_NAME, summaryText } from '@/shared/words/table.ts';
import { datedEntries } from '@/shared/words/views.ts';
import * as m from '@/paraglide/messages.js';

type Choice = Extract<Field, { kind: 'choice' }>;
/** The summaries worth a place in the overview: values, not counts of filled cells. */
const FIGURES: SummaryOp[] = ['sum', 'avg', 'min', 'max'];

/** What the blocks Trame draws by itself read (spec 042). */
export interface Shown {
  types: Type[];
  /** The entries this view keeps: what its own blocks read. */
  entries: Entry[];
  /** The collection whose stages are counted, and the choice they follow (spec 034). */
  staged: Type | undefined;
  stage: Choice | null;
  /** Where the figures to show were chosen: under the columns of a table (spec 033). */
  tables: Record<string, TableSettings>;
}

export function Own({ kind, ...shown }: Shown & { kind: OwnBlock }) {
  if (kind === 'figures') return <KeyFigures {...shown} />;
  if (kind === 'stages') return <Stages {...shown} />;
  return <Coming {...shown} />;
}

function Kpi({ label, value, note }: Readonly<{ label: string; value: ReactNode; note: string }>) {
  return (
    <div>
      <small>{label}</small>
      <span className="v">{value}</span>
      <div className="d">{note}</div>
    </div>
  );
}

function KeyFigures({ types, entries, staged, stage, tables }: Shown) {
  const dated = datedEntries(entries, types);
  const soon = dated.filter(
    (x) => x.field.deadline && daysUntil(x.date) >= 0 && daysUntil(x.date) <= 30,
  );
  const kpis: { label: string; value: ReactNode; note: string }[] = [
    {
      label: m.overview_entries(),
      value: entries.length,
      note: types
        .map((t) => `${t.name} : ${entries.filter((e) => e.typeId === t.id).length}`)
        .join(' · '),
    },
  ];
  if (staged && stage && doneOption(stage)) {
    const last = doneOption(stage);
    const open = entries.filter((e) => e.typeId === staged.id && e.values[stage.key] !== last);
    kpis.push({
      label: m.overview_open(),
      value: open.length,
      note: m.overview_open_note({ stage: last ?? '' }),
    });
  }
  for (const type of types)
    for (const field of type.fields) {
      const op = tables[type.id]?.summary?.[field.key];
      if (!op || !FIGURES.includes(op)) continue;
      const mine = entries.filter((e) => e.typeId === type.id);
      kpis.push({
        label: `${SUMMARY_NAME[op]()} · ${field.label}`,
        value: summaryText(op, field, summarize(op, field, mine)),
        note: types.length > 1 ? type.name : m.overview_sum_note(),
      });
    }
  if (dated.some((x) => x.field.deadline))
    kpis.push({
      label: m.overview_deadlines(),
      value: soon.length,
      note: soon.length ? m.overview_to_look() : m.overview_nothing_urgent(),
    });
  return (
    <div className="kpis" style={{ '--n': kpis.length } as React.CSSProperties}>
      {kpis.map((k) => (
        <Kpi key={k.label} {...k} />
      ))}
    </div>
  );
}

function Stages({ entries, staged, stage }: Shown) {
  if (!stage || !staged) return null;
  const counts = stage.options.map((o) => ({
    o,
    n: entries.filter((e) => e.typeId === staged.id && e.values[stage.key] === o).length,
  }));
  const most = Math.max(1, ...counts.map((s) => s.n));
  return (
    <div className="blk">
      <div className="blk-h">
        <h2>{m.overview_by_stage()}</h2>
      </div>
      <div className="bars">
        {counts.map(({ o, n }) => (
          <div className="br" key={o}>
            <span>{o}</span>
            <span className="tr">
              <i style={{ width: n ? `${Math.max(2, (n / most) * 100)}%` : 0 }} />
            </span>
            <span className="num" style={{ textAlign: 'right' }}>
              {n}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Coming({ types, entries }: Shown) {
  const navigate = useNavigate();
  const ahead = datedEntries(entries, types).filter((x) => daysUntil(x.date) >= 0);
  const open = (id: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, e: id, add: undefined }),
    });
  return (
    <div className="blk">
      <div className="blk-h">
        <h2>{m.overview_coming()}</h2>
      </div>
      {ahead.length ? (
        ahead.slice(0, 4).map((x) => (
          <div className="it click" key={x.entry.id} {...openProps(() => open(x.entry.id))}>
            <span className="t num">{formatDate(x.date).slice(0, 5)}</span>
            <span className="body">
              <b>{titleOf(x.entry)}</b>
              <small>
                {x.field.label} · {relative(x.date)}
              </small>
            </span>
            <span className="end">
              <Icon name="i-chev" />
            </span>
          </div>
        ))
      ) : (
        <div className="empty">{m.overview_nothing_ahead()}</div>
      )}
    </div>
  );
}
