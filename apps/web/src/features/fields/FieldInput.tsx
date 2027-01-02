import { useEffect, useState } from 'react';
import { ME } from '@trame/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import { call } from '@/shared/data/api.ts';
import type { Entry, Field, Value } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { DayInput } from './DayInput.tsx';
import { titleOf } from '@/shared/words/format.ts';
import { TextEditor } from '@/features/writing/index.ts';
import { iso, isoMoment } from '@/shared/words/time.ts';
import * as m from '@/paraglide/messages.js';

/** The values a new entry starts with (spec 035): the default of each field that has one. */
export function defaultsOf(fields: Field[], me: string): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const f of fields) {
    if (!('default' in f) || f.default === undefined) continue;
    out[f.key] =
      f.kind === 'date'
        ? f.time
          ? isoMoment(new Date())
          : iso(new Date())
        : f.kind === 'choice' && f.multiple
          ? [f.default]
          : f.kind === 'money'
            ? { amount: f.default, currency: f.currency }
            : f.kind === 'person'
              ? f.multiple
                ? [me]
                : me
              : f.default;
  }
  return out;
}

/** The values an entry keeps when it moves: same key and same kind in the other collection. */
export function carried(from: Field[], to: Field[], values: Record<string, Value>) {
  const kept: Record<string, Value> = {};
  for (const field of to) {
    const before = from.find((f) => f.key === field.key);
    if (before?.kind === field.kind && values[field.key] !== undefined)
      kept[field.key] = values[field.key]!;
  }
  // A title the other collection asks for starts from the entry's name.
  if (to.some((f) => f.key === 'title') && kept.title === undefined) {
    const name = titleOf({ values });
    if (name !== m.entry_untitled()) kept.title = name;
  }
  return kept;
}

/** The entries a link field may point to, read when the form opens. */
function LinkInput({
  field,
  value,
  onChange,
}: Readonly<{
  field: Extract<Field, { kind: 'link' }>;
  value: unknown;
  onChange: (v: unknown) => void;
}>) {
  const { space } = useConsole();
  const [options, setOptions] = useState<Entry[]>([]);
  useEffect(() => {
    if (space.shared)
      return setOptions(space.shared.entries.filter((e) => e.typeId === field.target));
    void call<{ entries: Entry[] }>(
      'GET',
      `/v1/spaces/${space.id}/entries?type=${field.target}&limit=500`,
    )
      .then((r) => setOptions(r.entries))
      .catch(() => setOptions([]));
  }, [space.id, space.shared, field.target]);
  const current = Array.isArray(value) ? (value as string[]) : value ? [value as string] : [];
  return (
    <select
      className="finp"
      aria-label={field.label}
      multiple={field.multiple}
      value={field.multiple ? current : (current[0] ?? '')}
      onChange={(e) =>
        onChange(
          field.multiple
            ? [...e.target.selectedOptions].map((o) => o.value)
            : e.target.value || null,
        )
      }
    >
      {field.multiple ? null : <option value="">—</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {titleOf(o)}
        </option>
      ))}
    </select>
  );
}

/**
 * The people of a person field (spec 037): one in a list, or several to tick. Someone who left
 * stays shown until they are taken out. `relative` offers « me », worked out by whoever uses it.
 */
function PersonInput({
  field,
  value,
  onChange,
  relative,
}: Readonly<{
  field: Extract<Field, { kind: 'person' }>;
  value: unknown;
  onChange: (v: unknown) => void;
  relative: boolean;
}>) {
  const { people } = useConsole().structure;
  const current = Array.isArray(value) ? (value as string[]) : value ? [value as string] : [];
  const known = [...(relative ? [{ id: ME, name: m.person_me() }] : []), ...people];
  const options = [
    ...known,
    ...current
      .filter((id) => !known.some((p) => p.id === id))
      .map((id) => ({ id, name: m.person_former() })),
  ];
  return field.multiple ? (
    <span className="choices" role="group" aria-label={field.label}>
      {options.map((p) => (
        <label key={p.id} className="check">
          <input
            type="checkbox"
            checked={current.includes(p.id)}
            onChange={(e) =>
              onChange(e.target.checked ? [...current, p.id] : current.filter((x) => x !== p.id))
            }
          />
          {p.name}
        </label>
      ))}
    </span>
  ) : (
    <select
      className="finp"
      aria-label={field.label}
      value={current[0] ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">—</option>
      {options.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

/** The longest text the server keeps in a field. */
const MAX_LONG = 20_000;

const decimalMark = (amount: string) => (getLocale() === 'fr' ? amount.replace('.', ',') : amount);

/** One input per field kind (mockup `inputFor`); files are attached with spec 008. */
export function FieldInput({
  field,
  value,
  onChange,
  plain = false,
  relative = false,
}: Readonly<{
  field: Field;
  value: unknown;
  onChange: (v: unknown) => void;
  /** A bare box for a long text, where there is no room for the editor (a table's cell). */
  plain?: boolean;
  /** For a template or a filter: « me », and dates said from the day it is used (spec 037). */
  relative?: boolean;
}>) {
  switch (field.kind) {
    case 'text':
      return field.long && !plain ? (
        <TextEditor
          label={field.label}
          value={(value as string) ?? ''}
          onChange={onChange}
          max={MAX_LONG}
        />
      ) : field.long ? (
        <textarea
          className="finp"
          rows={5}
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className="finp"
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'person':
      return <PersonInput field={field} value={value} onChange={onChange} relative={relative} />;
    case 'date':
      if (relative)
        return <DayInput field={field} value={(value as string) ?? ''} onChange={onChange} />;
      return <DateInput field={field} value={(value as string) ?? ''} onChange={onChange} />;
    case 'checkbox':
      return (
        <input
          type="checkbox"
          className="fcheck"
          aria-label={field.label}
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
      );
    case 'money': {
      // A stored amount reads with the person's decimal mark; what they type is kept as typed.
      const amount =
        value && typeof value === 'object' && 'amount' in value
          ? decimalMark((value as { amount: string }).amount)
          : ((value as string) ?? '');
      return (
        <span className="money-in">
          <input
            className="finp"
            inputMode="decimal"
            aria-label={field.label}
            value={amount}
            onChange={(e) => onChange(e.target.value)}
            placeholder="0,00"
          />
          <span className="muted">
            {value && typeof value === 'object' && 'currency' in value
              ? (value as { currency: string }).currency
              : field.currency}
          </span>
        </span>
      );
    }
    case 'number':
      return (
        <input
          className="finp"
          inputMode="decimal"
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'choice':
      return field.multiple ? (
        <span className="choices">
          {field.options.map((o) => {
            const list = Array.isArray(value) ? (value as string[]) : [];
            return (
              <label key={o} className="check">
                <input
                  type="checkbox"
                  checked={list.includes(o)}
                  onChange={(e) =>
                    onChange(e.target.checked ? [...list, o] : list.filter((x) => x !== o))
                  }
                />
                {o}
              </label>
            );
          })}
        </span>
      ) : (
        <select
          className="finp"
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">—</option>
          {field.options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
    case 'link':
      return <LinkInput field={field} value={value} onChange={onChange} />;
    case 'file':
      return null;
  }
}

/**
 * A date, with its hour when the field has one, and its end when it has one (spec 022): the value
 * is `start` or `start/end`, as the server keeps it.
 */
function DateInput({
  field,
  value,
  onChange,
}: Readonly<{
  field: Extract<Field, { kind: 'date' }>;
  value: string;
  onChange: (v: string) => void;
}>) {
  const [start = '', end = ''] = value.split('/');
  const type = field.time ? 'datetime-local' : 'date';
  const join = (a: string, b: string) => (a && field.end && b ? `${a}/${b}` : a);
  return (
    <span className="date-in">
      <input
        className="finp"
        type={type}
        aria-label={field.end ? m.date_start() : field.label}
        value={start}
        onChange={(e) => onChange(join(e.target.value, end))}
      />
      {field.end ? (
        <>
          <span className="muted">{m.date_to()}</span>
          <input
            className="finp"
            type={type}
            aria-label={m.date_end()}
            min={start || undefined}
            value={end}
            onChange={(e) => onChange(join(start, e.target.value))}
          />
        </>
      ) : null}
    </span>
  );
}

/** The form's raw value turned into what the pipe expects: empty means cleared (null). */
export type Draft = Record<string, unknown>;
type Values = Record<string, Value>;

export function toPatch(fields: Field[], draft: Draft, before: Values): Draft {
  const patch: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.kind === 'file' || !(field.key in draft)) continue;
    let raw = draft[field.key];
    if (typeof raw === 'string') raw = raw.trim();
    const empty =
      raw === '' || raw === null || raw === undefined || (Array.isArray(raw) && raw.length === 0);
    let next: unknown = empty ? null : raw;
    if (!empty && field.kind === 'number') {
      const n = Number(String(raw).replace(',', '.'));
      // What is not a number goes as typed, so the server refuses it instead of clearing the value.
      next = Number.isNaN(n) ? raw : n;
    }
    // An amount nobody touched is still the stored one, not what was typed.
    if (!empty && field.kind === 'money' && typeof raw !== 'object')
      next = {
        amount: String(raw).replace(',', '.'),
        // An amount keeps the currency it was written in.
        currency:
          (before[field.key] as { currency?: string } | undefined)?.currency ?? field.currency,
      };
    const old = before[field.key];
    const same =
      (next === null && old === undefined) ||
      JSON.stringify(next) === JSON.stringify(old) ||
      (field.kind === 'money' &&
        next !== null &&
        old !== undefined &&
        Number((next as { amount: string }).amount) === Number((old as { amount: string }).amount));
    if (!same) patch[field.key] = next;
  }
  return patch;
}
