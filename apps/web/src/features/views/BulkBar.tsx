import { useState } from 'react';
import { Icon } from '@trame/design';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
import * as m from '@/paraglide/messages.js';
import {
  canApply,
  isComputed,
  isLocked,
  isRequired,
  type Entry,
  type Field,
  type Type,
} from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { carried, FieldInput, toPatch } from '@/features/fields/index.ts';

/** What one Change may hold (the server's limit). */
const MOST = 200;

/** Fields that can take one same value in many entries: never a unique one, a computed one, a file. */
const sameable = (f: Field) =>
  !isLocked(f) && f.kind !== 'file' && !(f.kind === 'text' && f.unique);

/**
 * What to do with the entries chosen in a table (spec 032). Each action is one Change, so one
 * « Annuler » takes it all back.
 */
export function BulkBar({
  type,
  entries,
  onDone,
}: Readonly<{ type: Type; entries: Entry[]; onDone: () => void }>) {
  const { space, structure, submit, toast } = useConsole();
  const [mode, setMode] = useState<'edit' | 'move' | 'delete' | null>(null);
  const fields = type.fields.filter(sameable);
  const [key, setKey] = useState(
    fields.find((f) => f.key !== 'title')?.key ?? fields[0]?.key ?? '',
  );
  const [value, setValue] = useState<unknown>(undefined);
  // In what is shared with them, a person adds and corrects; the rest is its owner's.
  const targets = space.shared ? [] : structure.types.filter((t) => t.id !== type.id);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const field = fields.find((f) => f.key === key);
  const target = targets.find((t) => t.id === to);
  const count = entries.length;
  const proposes = !canApply(space.role);
  const empty =
    value === undefined ||
    value === null ||
    (typeof value === 'string' && !value.trim()) ||
    (Array.isArray(value) && !value.length);
  const clears = empty && field?.kind !== 'checkbox';
  const cannotClear = Boolean(field && clears && isRequired(field));

  async function send(ops: unknown[], done: string) {
    if (!ops.length) {
      toast(m.bulk_same());
      return;
    }
    setBusy(true);
    const change = await submit({ ops }, done);
    setBusy(false);
    if (change) onDone();
  }
  const applyValue = () =>
    field &&
    send(
      entries
        .map((e) => ({
          op: 'entry.update',
          entry: e.id,
          // An empty input clears; an unticked box is a value.
          values: toPatch(
            [field],
            { [field.key]: field.kind === 'checkbox' ? value === true : (value ?? null) },
            e.values,
          ),
        }))
        .filter((op) => Object.keys(op.values).length),
      m.toast_bulk_saved({ count }),
    );
  const applyMove = () =>
    target &&
    send(
      entries.map((e) => ({
        op: 'entry.move',
        entry: e.id,
        type: target.id,
        values: carried(type.fields, target.fields, e.values),
      })),
      m.toast_bulk_moved({ count, where: target.name }),
    );
  const applyDelete = () =>
    send(
      entries.map((e) => ({ op: 'entry.delete', entry: e.id })),
      m.toast_bulk_deleted({ count }),
    );

  // Fields filled in the chosen entries that have no place in the other collection.
  const left = target
    ? type.fields
        .filter((f) => !isComputed(f) && entries.some((e) => e.values[f.key] !== undefined))
        .filter((f) =>
          entries.some(
            (e) =>
              e.values[f.key] !== undefined &&
              carried(type.fields, target.fields, e.values)[f.key] === undefined,
          ),
        )
        .map((f) => f.label)
    : [];
  const choose = (next: typeof mode) => setMode(mode === next ? null : next);

  return (
    <div className="bulk" role="region" aria-label={m.bulk_label()}>
      <div className="bulk-r bulk-top">
        <b>{m.bulk_count({ count })}</b>
        <div className="sp" />
        {count > MOST ? (
          <span className="muted">{m.bulk_most({ most: MOST })}</span>
        ) : (
          <>
            {field ? (
              <button
                className={`btn sm${mode === 'edit' ? ' on' : ''}`}
                type="button"
                aria-expanded={mode === 'edit'}
                onClick={() => choose('edit')}
              >
                <Icon name="i-pen" />
                {m.bulk_edit()}
              </button>
            ) : null}
            {targets.length ? (
              <button
                className={`btn sm${mode === 'move' ? ' on' : ''}`}
                type="button"
                aria-expanded={mode === 'move'}
                onClick={() => choose('move')}
              >
                <Icon name="i-merge" />
                {m.entry_move_submit()}
              </button>
            ) : null}
            {space.shared ? null : (
              <button
                className="btn sm ghost danger"
                type="button"
                aria-expanded={mode === 'delete'}
                onClick={() => choose('delete')}
              >
                <Icon name="i-x" />
                {m.bulk_delete()}
              </button>
            )}
          </>
        )}
        <button className="btn sm ghost bulk-clear" type="button" onClick={onDone}>
          {m.bulk_clear()}
        </button>
      </div>
      {count <= MOST && mode === 'edit' && field ? (
        <div className="bulk-r">
          <select
            className="finp"
            aria-label={m.field_one()}
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setValue(undefined);
            }}
          >
            {fields.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
          <span className="bulk-v" role="group" aria-label={field.label}>
            <FieldInput key={field.key} field={field} value={value} onChange={setValue} />
          </span>
          <button
            className={`btn sm${clears ? '' : ' pri'}`}
            type="button"
            disabled={busy || cannotClear}
            onClick={() => void applyValue()}
          >
            {proposes ? m.propose_submit() : clears ? m.bulk_empty() : m.bulk_apply()}
          </button>
          {cannotClear ? <span className="muted">{m.field_required()}</span> : null}
        </div>
      ) : null}
      {count <= MOST && mode === 'move' ? (
        <div className="bulk-r">
          <select
            className="finp"
            aria-label={m.entry_move_to()}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          >
            <option value="">{m.entry_move_to()}</option>
            <TypeOptions structure={structure} types={targets} />
          </select>
          <button
            className="btn sm pri"
            type="button"
            disabled={busy || !target}
            onClick={() => void applyMove()}
          >
            {proposes ? m.propose_submit() : m.entry_move_submit()}
          </button>
          {left.length ? (
            <span className="bulk-warn">{m.bulk_left({ fields: left.join(', ') })}</span>
          ) : null}
        </div>
      ) : null}
      {count <= MOST && mode === 'delete' ? (
        <div className="bulk-r">
          <span>{m.bulk_delete_ask({ count })}</span>
          <button
            className="btn sm danger"
            type="button"
            disabled={busy}
            onClick={() => void applyDelete()}
          >
            {proposes ? m.propose_submit() : m.bulk_delete()}
          </button>
          <button className="btn sm ghost" type="button" onClick={() => setMode(null)}>
            {m.cancel()}
          </button>
        </div>
      ) : null}
    </div>
  );
}
