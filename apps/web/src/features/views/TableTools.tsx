import { type ReactNode, useState } from 'react';
import { type IconName, Icon } from '@trame/design';
import {
  type DateStep,
  DATE_STEPS,
  type ViewKind,
  shownFields,
  type TableSettings,
  canGroup,
  canCover,
} from '@trame/contracts';
import type { Field, Type } from '@/shared/data/shapes.ts';
import { omit, activeCount, firstFields } from '@/shared/words/table.ts';
import * as m from '@/paraglide/messages.js';
import { put, Remove, without, WherePanel } from './Conditions.tsx';

export const STEP_NAME: Record<DateStep, () => string> = {
  day: m.step_day,
  week: m.step_week,
  month: m.step_month,
  quarter: m.step_quarter,
  year: m.step_year,
};

type Panel = 'where' | 'sort' | 'group' | 'columns';
const PANELS: { panel: Panel; icon: IconName; name: () => string }[] = [
  { panel: 'where', icon: 'i-filter', name: m.tool_where },
  { panel: 'sort', icon: 'i-sort', name: m.tool_sort },
  { panel: 'group', icon: 'i-group', name: m.tool_group },
  { panel: 'columns', icon: 'i-table', name: m.tool_columns },
];

function FieldPick({
  fields,
  value,
  label,
  onChange,
}: Readonly<{ fields: Field[]; value: string; label: string; onChange: (key: string) => void }>) {
  return (
    <select
      className="finp"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {fields.map((f) => (
        <option key={f.key} value={f.key}>
          {f.label}
        </option>
      ))}
    </select>
  );
}

function Direction({
  desc,
  label,
  onChange,
}: Readonly<{ desc: boolean; label: string; onChange: (desc: boolean) => void }>) {
  return (
    <select
      className="finp"
      aria-label={label}
      value={desc ? 'desc' : 'asc'}
      onChange={(e) => onChange(e.target.value === 'desc')}
    >
      <option value="asc">{m.order_asc()}</option>
      <option value="desc">{m.order_desc()}</option>
    </select>
  );
}

/** Up to three fields, the first one leading: the order of a table, or its groups. */
function LevelsPanel({
  kind,
  fields,
  levels,
  onChange,
}: Readonly<{
  kind: 'sort' | 'group';
  fields: Field[];
  levels: { field: string; desc?: boolean | undefined; by?: DateStep | undefined }[];
  onChange: (next: { field: string; desc?: boolean; by?: DateStep }[]) => void;
}>) {
  const clean = levels.map((l) => ({
    field: l.field,
    ...(l.desc ? { desc: true } : {}),
    ...(l.by ? { by: l.by } : {}),
  }));
  const free = fields.filter((f) => !levels.some((l) => l.field === f.key));
  return (
    <>
      {clean.map((level, i) => {
        const field = fields.find((f) => f.key === level.field);
        if (!field) return null;
        return (
          <div className="tt-row" key={level.field}>
            <span className="tt-lead">{i ? m.tool_then() : m.tool_by()}</span>
            <FieldPick
              fields={fields.filter((f) => f === field || free.includes(f))}
              value={field.key}
              label={m.tool_field()}
              onChange={(key) => onChange(put(clean, i, { field: key }))}
            />
            {kind === 'group' && field.kind === 'date' ? (
              <select
                className="finp"
                aria-label={m.tool_step()}
                value={level.by ?? 'month'}
                onChange={(e) =>
                  onChange(put(clean, i, { ...level, by: e.target.value as DateStep }))
                }
              >
                {DATE_STEPS.map((s) => (
                  <option key={s} value={s}>
                    {STEP_NAME[s]()}
                  </option>
                ))}
              </select>
            ) : null}
            <Direction
              desc={level.desc === true}
              label={m.tool_order()}
              onChange={(desc) => {
                const rest = omit(level, 'desc');
                onChange(put(clean, i, desc ? { ...rest, desc } : rest));
              }}
            />
            <Remove onClick={() => onChange(without(clean, i))} />
          </div>
        );
      })}
      {clean.length < 3 && free.length ? (
        <button
          className="btn sm"
          type="button"
          onClick={() => onChange([...clean, { field: free[0]!.key }])}
        >
          <Icon name="i-plus" />
          {kind === 'sort' ? m.tool_add_sort() : m.tool_add_group_by()}
        </button>
      ) : null}
    </>
  );
}

/** What can be set in each layout: a card is filtered, and says what it shows. */
const CARDS = new Set<ViewKind>(['kanban', 'gallery', 'feed', 'timeline', 'tree']);
const COVERED = new Set<ViewKind>(['kanban', 'gallery', 'feed']);
const SORTED = new Set<ViewKind>(['gallery', 'feed', 'tree']);
const panelsOf = (kind: ViewKind): Panel[] =>
  kind === 'table'
    ? ['where', 'sort', 'group', 'columns']
    : [
        'where',
        ...(SORTED.has(kind) ? (['sort'] as const) : []),
        ...(CARDS.has(kind) ? (['columns'] as const) : []),
      ];

/** Where the picture of a card comes from: a field, or none. */
function CoverPick({
  fields,
  kind,
  cover,
  onChange,
}: Readonly<{
  fields: Field[];
  kind: ViewKind;
  cover: string | null | undefined;
  onChange: (next: string | null | undefined) => void;
}>) {
  // Columns show no picture until one is chosen; the others start with the first there is.
  const starts = kind !== 'kanban';
  return (
    <label className="tt-cover">
      {m.cover()}
      <select
        className="finp sm"
        value={cover === null ? '-' : (cover ?? (starts ? '' : '-'))}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === '' ? undefined : v === '-' ? (starts ? null : undefined) : v);
        }}
      >
        {starts ? <option value="">{m.cover_first()}</option> : null}
        {fields.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
        <option value="-">{m.cover_none()}</option>
      </select>
    </label>
  );
}

function ColumnsPanel({
  type,
  first,
  columns,
  onChange,
}: Readonly<{
  type: Type;
  /** What this layout shows when nobody chose. */
  first: Field[];
  columns: string[] | undefined;
  onChange: (next: string[] | undefined) => void;
}>) {
  const shown = shownFields(type.fields, columns, first).map((f) => f.key);
  const hidden = type.fields.filter((f) => f.key !== 'title' && !shown.includes(f.key));
  const move = (at: number, by: number) => {
    const next = [...shown];
    const [key] = next.splice(at, 1);
    next.splice(at + by, 0, key!);
    onChange(next);
  };
  const label = (key: string) => type.fields.find((f) => f.key === key)?.label ?? key;
  return (
    <>
      <ul className="tt-cols">
        {shown.map((key, i) => (
          <li key={key}>
            <label className="check">
              <input type="checkbox" checked onChange={() => onChange(without(shown, i))} />
              {label(key)}
            </label>
            <button
              className="iconbtn up"
              type="button"
              disabled={i === 0}
              aria-label={m.column_up({ name: label(key) })}
              title={m.column_up({ name: label(key) })}
              onClick={() => move(i, -1)}
            >
              <Icon name="i-chev" />
            </button>
            <button
              className="iconbtn dn"
              type="button"
              disabled={i === shown.length - 1}
              aria-label={m.column_down({ name: label(key) })}
              title={m.column_down({ name: label(key) })}
              onClick={() => move(i, 1)}
            >
              <Icon name="i-chev" />
            </button>
          </li>
        ))}
        {hidden.map((f) => (
          <li key={f.key}>
            <label className="check">
              <input type="checkbox" checked={false} onChange={() => onChange([...shown, f.key])} />
              {f.label}
            </label>
          </li>
        ))}
      </ul>
      {columns ? (
        <button className="btn sm ghost" type="button" onClick={() => onChange(undefined)}>
          {m.columns_default()}
        </button>
      ) : null}
    </>
  );
}

/**
 * The settings of one collection as it is read here (spec 033): each button says how many are on
 * and opens its panel below, never over the table. A layout that is not a table only filters.
 */
export function TableTools({
  type,
  settings,
  onChange,
  kind = 'table',
  children,
}: Readonly<{
  type: Type;
  settings: TableSettings;
  onChange: (next: TableSettings) => void;
  kind?: ViewKind;
  children?: ReactNode;
}>) {
  const [open, setOpen] = useState<Panel | null>(null);
  const counts = activeCount(settings);
  const set = <K extends keyof TableSettings>(key: K, value: TableSettings[K] | undefined) => {
    const rest = omit(settings, key);
    onChange(value === undefined ? rest : { ...rest, [key]: value });
  };
  const sortable = type.fields.filter((f) => f.kind !== 'file');
  const groupable = type.fields.filter((f) => canGroup(f) && !(f.kind === 'text' && f.long));
  return (
    <div className="tt">
      <div className="tt-bar" role="group" aria-label={m.tool_label({ name: type.name })}>
        {PANELS.filter((p) => panelsOf(kind).includes(p.panel)).map((p) => (
          <button
            key={p.panel}
            className={`btn sm ghost${open === p.panel ? ' open' : ''}${counts[p.panel] ? ' lit' : ''}`}
            type="button"
            aria-expanded={open === p.panel}
            onClick={() => setOpen(open === p.panel ? null : p.panel)}
          >
            <Icon name={p.icon} />
            {p.panel === 'columns' && kind !== 'table' ? m.shown_fields() : p.name()}
            {counts[p.panel] && p.panel !== 'columns' ? (
              <b className="n">{counts[p.panel]}</b>
            ) : null}
          </button>
        ))}
        {children}
      </div>
      {open ? (
        <div className="tt-panel">
          {open === 'where' ? (
            <WherePanel
              fields={type.fields}
              where={settings.where}
              onChange={(w) => set('where', w.rules.length ? w : undefined)}
            />
          ) : open === 'sort' ? (
            <LevelsPanel
              kind="sort"
              fields={sortable}
              levels={settings.sort ?? []}
              onChange={(next) => set('sort', next.length ? next : undefined)}
            />
          ) : open === 'group' ? (
            <LevelsPanel
              kind="group"
              fields={groupable}
              levels={settings.group ?? []}
              onChange={(next) => set('group', next.length ? next : undefined)}
            />
          ) : (
            <>
              <ColumnsPanel
                type={type}
                first={firstFields(kind, type)}
                columns={settings.columns}
                onChange={(next) => set('columns', next)}
              />
              {COVERED.has(kind) && type.fields.some(canCover) ? (
                <CoverPick
                  fields={type.fields.filter(canCover)}
                  kind={kind}
                  cover={settings.cover}
                  onChange={(next) => set('cover', next)}
                />
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
