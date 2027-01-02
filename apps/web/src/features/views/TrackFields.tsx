import {
  trackAmounts,
  trackDates,
  trackGoals,
  trackRows,
  type TrackSettings,
} from '@trame/contracts';
import type { Field, Structure, Type } from '@/shared/data/shapes.ts';
import type { Holder } from '@/shared/words/holders.tsx';
import { keyFrom } from '@/shared/words/views.ts';
import * as m from '@/paraglide/messages.js';

/**
 * A tracker being set up (spec 043): the log that exists, or the collection to follow, for which Trame
 * makes the log. `new` for a number or a weekly rhythm adds that field.
 */
export interface TrackDraft {
  /** « log:type:field », or « new:type ». */
  what: string;
  date: string;
  amount: string;
  perWeek: string;
}

/** The logs these collections have: a day, and a link to what is followed. */
function logsOf(holder: Holder, structure: Structure) {
  const mine = new Set(holder.types.map((t) => t.id));
  return structure.types.flatMap((log) =>
    trackDates(log.fields as Field[]).length
      ? (trackRows(log.fields as Field[]) as Field[]).flatMap((row) => {
          const target =
            row.kind === 'link' ? structure.types.find((t) => t.id === row.target) : undefined;
          if (row.kind === 'link' && !target) return [];
          if (!mine.has(log.id) && !(target && mine.has(target.id))) return [];
          return [{ log, row, target }];
        })
      : [],
  );
}

export function startTrack(
  holder: Holder,
  structure: Structure,
  saved?: TrackSettings,
): TrackDraft {
  if (saved)
    return {
      what: `log:${saved.type}:${saved.row}`,
      date: saved.date,
      amount: saved.amount ?? '',
      perWeek: saved.perWeek ?? '',
    };
  const linked = logsOf(holder, structure).find((l) => l.target);
  if (linked) return onLog(linked.log, linked.row.key);
  return { what: `new:${holder.types[0]?.id ?? ''}`, date: '', amount: '', perWeek: '' };
}
const onLog = (log: Type, row: string): TrackDraft => ({
  what: `log:${log.id}:${row}`,
  date: trackDates(log.fields)[0]?.key ?? '',
  amount: '',
  perWeek: '',
});

const read = (draft: TrackDraft, structure: Structure) => {
  const [how, id, row] = draft.what.split(':');
  const type = structure.types.find((t) => t.id === id);
  const link = how === 'log' ? type?.fields.find((f) => f.key === row) : undefined;
  const rows =
    how === 'new'
      ? type
      : link?.kind === 'link'
        ? structure.types.find((t) => t.id === link.target)
        : undefined;
  return { fresh: how === 'new', type, row, rows };
};
export const trackReady = (draft: TrackDraft, structure: Structure) => {
  const { fresh, type } = read(draft, structure);
  return Boolean(type && (fresh || draft.date));
};

/**
 * What to change first, then the settings once the log's id is known: the log when there is none, the
 * perWeek's field when it is asked.
 */
export function trackPlan(draft: TrackDraft, structure: Structure) {
  const { fresh, type, row, rows } = read(draft, structure);
  const ops: object[] = [];
  let perWeek = draft.perWeek;
  if (fresh && type)
    ops.push({
      op: 'type.create',
      type: {
        name: m.track_log_name({ name: type.name }).slice(0, 60),
        appId: type.appId,
        fields: [
          { key: 'title', label: m.field_title(), kind: 'text' },
          { key: 'what', label: type.name, kind: 'link', target: type.id },
          { key: 'day', label: m.track_log_day(), kind: 'date' },
          ...(draft.amount ? [{ key: 'amount', label: m.track_log_amount(), kind: 'number' }] : []),
        ],
      },
    });
  if (perWeek === 'new' && rows) {
    perWeek = keyFrom(m.track_rhythm_field(), new Set(rows.fields.map((f) => f.key)));
    ops.push({
      op: 'type.update',
      type: rows.id,
      values: {
        fields: [...rows.fields, { key: perWeek, label: m.track_rhythm_field(), kind: 'number' }],
      },
    });
  }
  return {
    ops,
    fresh,
    settings: (made?: string): TrackSettings => ({
      ...(fresh
        ? { type: made!, row: 'what', date: 'day', ...(draft.amount ? { amount: 'amount' } : {}) }
        : {
            type: type!.id,
            row: row!,
            date: draft.date,
            ...(draft.amount ? { amount: draft.amount } : {}),
          }),
      ...(perWeek ? { perWeek } : {}),
    }),
  };
}

export function TrackFields({
  draft,
  holder,
  structure,
  onChange,
}: Readonly<{
  draft: TrackDraft;
  holder: Holder;
  structure: Structure;
  onChange: (draft: TrackDraft) => void;
}>) {
  const logs = logsOf(holder, structure);
  const { fresh, type, rows } = read(draft, structure);
  const dates = fresh || !type ? [] : (trackDates(type.fields) as Field[]);
  const amounts = fresh || !type ? [] : (trackAmounts(type.fields) as Field[]);
  const rhythms = rows ? (trackGoals(rows.fields) as Field[]) : [];
  return (
    <>
      <p className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
        {m.track_hint()}
      </p>
      <label className="field">
        <span>{m.track_what()}</span>
        <select
          className="finp"
          value={draft.what}
          onChange={(e) => {
            const [how, id, row] = e.target.value.split(':');
            onChange(
              how === 'log'
                ? onLog(
                    structure.types.find((t) => t.id === id)!,
                    row!,
                  )
                : { what: e.target.value, date: '', amount: '', perWeek: '' },
            );
          }}
        >
          {logs.map(({ log, row, target }) => (
            <option key={`${log.id}:${row.key}`} value={`log:${log.id}:${row.key}`}>
              {m.track_existing({ row: target?.name ?? row.label, log: log.name })}
            </option>
          ))}
          {holder.types.map((t) => (
            <option key={t.id} value={`new:${t.id}`}>
              {m.track_new_log({ name: t.name })}
            </option>
          ))}
        </select>
      </label>
      {fresh ? (
        <label className="check" style={{ marginBottom: 14 }}>
          <input
            type="checkbox"
            checked={Boolean(draft.amount)}
            onChange={(e) => onChange({ ...draft, amount: e.target.checked ? 'new' : '' })}
          />
          {m.track_with_amount()}
        </label>
      ) : null}
      {rows || dates.length > 1 || amounts.length ? (
        <details className="more-opts">
          <summary>{m.chart_more()}</summary>
          {rows ? (
            <label className="field">
              <span>{m.track_rhythm()}</span>
              <select
                className="finp"
                value={draft.perWeek}
                onChange={(e) => onChange({ ...draft, perWeek: e.target.value })}
              >
                <option value="">{m.track_no_rhythm()}</option>
                {rhythms.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
                <option value="new">{m.track_new_rhythm()}</option>
              </select>
            </label>
          ) : null}
          {amounts.length ? (
            <label className="field">
              <span>{m.track_amount()}</span>
              <select
                className="finp"
                value={draft.amount}
                onChange={(e) => onChange({ ...draft, amount: e.target.value })}
              >
                <option value="">{m.track_no_amount()}</option>
                {amounts.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {dates.length > 1 ? (
            <label className="field">
              <span>{m.track_date()}</span>
              <select
                className="finp"
                value={draft.date}
                onChange={(e) => onChange({ ...draft, date: e.target.value })}
              >
                {dates.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </details>
      ) : null}
    </>
  );
}
