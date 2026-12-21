import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { getLocale } from '@/paraglide/runtime.js';
import { stageField } from './views.ts';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import {
  call,
  canApply,
  canPropose,
  isRequired,
  isComputed,
  type Change,
  type Entry,
  type Field,
  type Type,
  type Effect,
  type Value,
} from './api.ts';
import { failure, useConsole } from './context.tsx';
import { FileBox, useDrop } from './FilesView.tsx';
import { Markdown } from './Markdown.tsx';
import { ValueView } from './ValueView.tsx';
import {
  formatTime,
  formatValue,
  isNumeric,
  summaryOf,
  titleOf,
  typeById,
  VIA_TEXT,
  whoOf,
} from './format.ts';
import * as m from '@/paraglide/messages.js';

const fieldsOf = (type: Type | null): Field[] => type?.fields ?? [];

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

export function useClose() {
  const navigate = useNavigate();
  return () =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        e: undefined,
        add: undefined,
        stage: undefined,
        f: undefined,
        at: undefined,
      }),
    });
}

export function SheetHead({ title, children }: Readonly<{ title: string; children?: ReactNode }>) {
  const close = useClose();
  return (
    <div className="sh-h">
      <button
        className="iconbtn"
        type="button"
        aria-label={m.close()}
        title={m.close()}
        onClick={close}
      >
        <Icon name="i-x" />
      </button>
      <b>{title}</b>
      <div className="sp" />
      {children}
    </div>
  );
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
    void call<{ entries: Entry[] }>(
      'GET',
      `/v1/spaces/${space.id}/entries?type=${field.target}&limit=500`,
    )
      .then((r) => setOptions(r.entries))
      .catch(() => setOptions([]));
  }, [space.id, field.target]);
  const current = Array.isArray(value) ? (value as string[]) : value ? [value as string] : [];
  return (
    <select
      className="finp"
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

const decimalMark = (amount: string) => (getLocale() === 'fr' ? amount.replace('.', ',') : amount);

/** One input per field kind (mockup `inputFor`); files are attached with spec 008. */
function FieldInput({
  field,
  value,
  onChange,
}: Readonly<{ field: Field; value: unknown; onChange: (v: unknown) => void }>) {
  switch (field.kind) {
    case 'text':
      return field.long ? (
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
    case 'date':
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
          <span className="muted">{field.currency}</span>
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
type Draft = Record<string, unknown>;
type Values = Record<string, Value>;

function toPatch(fields: Field[], draft: Draft, before: Values): Draft {
  const patch: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.kind === 'file' || !(field.key in draft)) continue;
    let raw = draft[field.key];
    if (typeof raw === 'string') raw = raw.trim();
    const empty =
      raw === '' || raw === null || raw === undefined || (Array.isArray(raw) && raw.length === 0);
    let next: unknown = empty ? null : raw;
    if (!empty && field.kind === 'number') next = Number(String(raw).replace(',', '.'));
    if (!empty && field.kind === 'money')
      next = { amount: String(raw).replace(',', '.'), currency: field.currency };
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

function EntryForm({
  fields: every,
  initial,
  seed,
  submitLabel,
  onSubmit,
  onCancel,
}: Readonly<{
  fields: Field[];
  initial: Record<string, Value>;
  /** Values the form starts from that are not yet the entry's (a move). */
  seed?: Record<string, Value>;
  submitLabel: string;
  onSubmit: (patch: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}>) {
  // Computed values are Trame's, never typed (spec 029).
  const fields = every.filter((f) => !isComputed(f));
  const [draft, setDraft] = useState<Record<string, unknown>>({ ...initial, ...seed });
  const [busy, setBusy] = useState(false);
  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await onSubmit(toPatch(fields, draft, initial));
    setBusy(false);
  }
  return (
    <form className="form" onSubmit={send}>
      {fields
        .filter((f) => f.kind !== 'file')
        .map((f) => (
          <label className="field" key={f.key}>
            <span>
              {f.label}
              {isRequired(f) ? <small className="muted"> · {m.field_required()}</small> : null}
            </span>
            <FieldInput
              field={f}
              value={draft[f.key]}
              onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
            />
          </label>
        ))}
      <div className="acts">
        <button className="btn sm pri" type="submit" disabled={busy}>
          <Icon name="i-check" />
          {submitLabel}
        </button>
        <button className="btn sm ghost" type="button" onClick={onCancel}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );
}

/** The entries whose link points to this one (spec 029), per collection and link field. */
interface LinkedHere {
  typeId: string;
  field: string;
  entries: { id: string; title: string }[];
}
interface SheetData {
  entry: Entry;
  deleted: boolean;
  history: Change[];
  linkedHere?: LinkedHere[];
}

/** The sheet of an entry (mockup `sheetEntry`): values, provenance, history; edit and delete. */
export function EntrySheet({ id }: Readonly<{ id: string }>) {
  const { viewer, space, structure, files, submit, revision } = useConsole();
  const close = useClose();
  const [data, setData] = useState<SheetData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    setEditing(false);
    call<SheetData>('GET', `/v1/spaces/${space.id}/entries/${id}`)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => setError(failure(e)));
  }, [space.id, id, version, revision]);

  if (error) {
    return (
      <aside className="sheet on">
        <SheetHead title={m.entry_title()} />
        <div className="sh-b">
          <p className="err">{error}</p>
        </div>
      </aside>
    );
  }
  if (!data) return <aside className="sheet on" aria-busy="true" />;
  const { entry, history, deleted, linkedHere = [] } = data;
  const type = typeById(structure, entry.typeId);
  const fields = fieldsOf(type);
  // Every field shows, empty ones as « — »; long texts and files have their own blocks.
  const shortFields = fields.filter((f) => !(f.kind === 'text' && f.long) && f.kind !== 'file');
  const app = type?.appId ? structure.apps.find((a) => a.id === type.appId) : null;
  // Values read in a file or deduced wait for a person to check them (spec 026).
  const known = (f: Field, how: string[]) =>
    entry.values[f.key] !== undefined && how.includes(entry.provenance[f.key]?.how ?? '');
  const unsure = fields.filter((f) => known(f, ['read', 'deduced']));
  const confirmed = fields.filter((f) => known(f, ['confirmed']));

  async function save(patch: Record<string, unknown>) {
    if (!Object.keys(patch).length) {
      setEditing(false);
      return;
    }
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: patch }] },
      m.toast_entry_saved(),
    );
    if (change) {
      setEditing(false);
      setVersion((v) => v + 1);
    }
  }
  async function remove() {
    const change = await submit(
      { ops: [{ op: 'entry.delete', entry: entry.id }] },
      m.toast_entry_deleted(),
    );
    if (change?.state === 'applied') close();
  }

  return (
    <aside className="sheet on" aria-label={titleOf(entry)}>
      <SheetHead title={titleOf(entry)}>
        {!editing && !deleted && canPropose(space.role) ? (
          <button className="btn sm ghost" type="button" onClick={() => setEditing(true)}>
            <Icon name="i-pen" />
            {m.edit()}
          </button>
        ) : null}
      </SheetHead>
      <div className="sh-b">
        <p className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
          {type ? `${app ? `${app.name} · ` : ''}${type.name}` : ''}
          {deleted ? ` · ${m.entry_deleted()}` : ''}
        </p>
        {editing ? (
          <EntryForm
            fields={fields}
            initial={entry.values}
            submitLabel={canApply(space.role) ? m.save() : m.propose_submit()}
            onSubmit={save}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <>
            {shortFields.length ? (
              <div className="props">
                {shortFields.map((f) => (
                  <Prop key={f.key} label={f.label}>
                    {entry.values[f.key] === undefined && f.kind !== 'checkbox' ? (
                      <span className="muted">—</span>
                    ) : (
                      <ValueView field={f} value={entry.values[f.key]} />
                    )}
                    {isComputed(f) ? <small className="how-c">{m.how_computed()}</small> : null}
                  </Prop>
                ))}
              </div>
            ) : null}
            {fields
              .filter((f) => f.kind === 'text' && f.long && entry.values[f.key] !== undefined)
              .map((f) => (
                <div key={f.key} className="long-block">
                  <div className="sh-sec">{f.label}</div>
                  <div className="longtxt">
                    <Markdown text={String(entry.values[f.key])} />
                  </div>
                </div>
              ))}
            {unsure.length ? (
              <Unsure
                entry={entry}
                fields={unsure}
                writes={!deleted && canPropose(space.role)}
                onDone={() => setVersion((v) => v + 1)}
              />
            ) : null}
            {confirmed.length ? (
              <p className="prov">
                <Icon name="i-check" />
                <span>
                  {m.prov_confirmed()} : {confirmed.map((f) => f.label).join(', ')}
                </span>
              </p>
            ) : null}
            {fields
              .filter((f) => f.kind === 'file')
              .map((f) => (
                <FileField
                  key={f.key}
                  field={f}
                  entry={entry}
                  writes={!deleted && canPropose(space.role)}
                  onChanged={() => setVersion((v) => v + 1)}
                />
              ))}
          </>
        )}
        {type && !deleted && !editing && canPropose(space.role) ? (
          moving ? (
            <MoveForm
              entry={entry}
              from={type}
              onDone={() => {
                setMoving(false);
                setVersion((v) => v + 1);
              }}
              onCancel={() => setMoving(false)}
            />
          ) : (
            <div className="acts" style={{ marginTop: 14 }}>
              <button className="btn sm" type="button" onClick={() => setMoving(true)}>
                <Icon name="i-merge" />
                {m.entry_move()}
              </button>
            </div>
          )
        ) : null}
        <LinkedHereList groups={linkedHere} />
        <Origin history={history} />
        <details className="hist-d">
          <summary>{m.changes_count({ count: history.length })}</summary>
          <div className="hist" style={{ marginTop: 10 }}>
            {history.map((h) => (
              <div key={h.id}>
                <b>{whoOf(h, viewer.email)}</b> · {summaryOf(h, structure, files)}
                <small>
                  {formatTime(h.createdAt)} · {VIA_TEXT[h.via]()}
                  {h.state === 'undone' ? ` · ${m.state_undone()}` : ''}
                </small>
              </div>
            ))}
          </div>
        </details>
        {!editing && !deleted && canPropose(space.role) ? (
          <button
            className="btn sm ghost danger"
            type="button"
            style={{ marginTop: 22 }}
            onClick={remove}
          >
            <Icon name="i-x" />
            {canApply(space.role) ? m.entry_delete() : m.entry_delete_propose()}
          </button>
        ) : null}
      </div>
    </aside>
  );
}

type FileRef = { file: string; role: string };
const refsOf = (value: unknown): FileRef[] =>
  (Array.isArray(value) ? value : []).map((r: unknown) =>
    typeof r === 'string' ? { file: r, role: '' } : (r as FileRef),
  );

/**
 * A file field of a record (mockup « Ajouter le fichier » / « Choisir dans Trame »). A drop files
 * the original and links it in one Change; removing a link leaves the file in Trame and the Drive.
 */
function FileField({
  field,
  entry,
  writes,
  onChanged,
}: Readonly<{ field: Field; entry: Entry; writes: boolean; onChanged: () => void }>) {
  const { files, structure, submit, toast } = useConsole();
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState('');
  const [role, setRole] = useState('');
  const multiple = field.kind === 'file' && field.multiple;
  const refs = refsOf(entry.values[field.key]);
  const candidates = files.filter((f) => !refs.some((r) => r.file === f.id));
  const kept = (next: unknown[]) => (multiple ? [...refs, ...next] : next);
  async function write(ops: unknown[], done: string) {
    const change = await submit({ ops }, done);
    if (change) onChanged();
    return change;
  }
  const drop = useDrop({
    app: typeById(structure, entry.typeId)?.appId ?? undefined,
    onUpload: (upload, name) =>
      void write(
        [
          { op: 'file.add', upload },
          {
            op: 'entry.update',
            entry: entry.id,
            values: { [field.key]: kept([{ fileOp: 0, role: '' }]) },
          },
        ],
        m.toast_file_added({ name }),
      ),
    onDuplicate: (file, name) => {
      toast(m.toast_file_known({ name }));
      if (refs.some((r) => r.file === file)) return;
      void write(
        [
          {
            op: 'entry.update',
            entry: entry.id,
            values: { [field.key]: kept([{ file, role: '' }]) },
          },
        ],
        m.toast_entry_saved(),
      );
    },
  });
  async function link(event: FormEvent) {
    event.preventDefault();
    const target = chosen || candidates[0]?.id;
    if (!target) return;
    const change = await write(
      [
        {
          op: 'entry.update',
          entry: entry.id,
          values: { [field.key]: kept([{ file: target, role: role.trim() }]) },
        },
      ],
      m.toast_entry_saved(),
    );
    if (change) {
      setPicking(false);
      setRole('');
      setChosen('');
    }
  }
  const unlink = (file: string) =>
    void write(
      [
        {
          op: 'entry.update',
          entry: entry.id,
          values: { [field.key]: refs.filter((r) => r.file !== file) },
        },
      ],
      m.toast_entry_saved(),
    );

  return (
    <div>
      <div className="sh-sec">
        {field.label}
        {multiple ? <span className="muted"> · {m.files_several()}</span> : null}
      </div>
      {refs.map((r) => {
        const file = files.find((f) => f.id === r.file);
        return file ? (
          <FileBox
            key={r.file}
            file={file}
            role={r.role}
            {...(writes ? { onRemove: () => unlink(r.file) } : {})}
          />
        ) : null;
      })}
      {!refs.length && !writes ? <p className="muted">—</p> : null}
      {writes && picking ? (
        <form className="form linkf" onSubmit={link}>
          <label className="field">
            <span>{m.files_in_trame()}</span>
            <select
              className="finp"
              required
              value={chosen || candidates[0]?.id}
              onChange={(e) => setChosen(e.target.value)}
            >
              {candidates.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{m.files_role()}</span>
            <input
              className="finp"
              value={role}
              maxLength={60}
              placeholder={m.files_role_example()}
              onChange={(e) => setRole(e.target.value)}
            />
          </label>
          <div className="acts">
            <button className="btn sm pri" type="submit">
              {m.files_link()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => setPicking(false)}>
              {m.cancel()}
            </button>
          </div>
        </form>
      ) : writes && (!refs.length || multiple) ? (
        <div className="facts">
          <button className="btn sm" type="button" disabled={drop.busy} onClick={drop.pick}>
            <Icon name="i-upload" />
            {drop.busy
              ? m.files_dropping()
              : refs.length
                ? m.files_add_another()
                : m.files_add_first()}
          </button>
          {candidates.length ? (
            <button className="btn sm ghost" type="button" onClick={() => setPicking(true)}>
              <Icon name="i-link" />
              {m.files_pick()}
            </button>
          ) : null}
        </div>
      ) : null}
      {drop.picker}
    </div>
  );
}

function Prop({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <>
      <div className="k">{label}</div>
      <div className="v">{children}</div>
    </>
  );
}

/** The add form of a collection (mockup `addForm`). */
export function AddSheet({
  typeId,
  stage,
  at,
}: Readonly<{ typeId: string; stage?: string; at?: string }>) {
  const { space, structure, submit } = useConsole();
  const close = useClose();
  const navigate = useNavigate();
  const type = typeById(structure, typeId);
  // Added from a column of stages: the entry starts in that stage.
  const stageKey = type && stage ? stageField(type)?.key : undefined;
  const start: Record<string, Value> = stageKey && stage ? { [stageKey]: stage } : {};
  // Added from a calendar slot: the date field starts on that slot.
  const [atKey, ...atValue] = (at ?? '').split('=');
  if (atKey && type?.fields.some((f) => f.key === atKey && f.kind === 'date'))
    start[atKey] = atValue.join('=');
  if (!type) return null;
  const fields = fieldsOf(type);
  async function create(patch: Record<string, unknown>) {
    const values = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== null));
    const change = await submit(
      { ops: [{ op: 'entry.create', type: type!.id, values }] },
      m.toast_entry_added(),
    );
    if (change?.state === 'applied') {
      const created = change.effects.find((e) => e.kind === 'entry.created');
      void navigate({
        to: '.',
        search: (prev: Record<string, unknown>) => ({
          ...prev,
          add: undefined,
          at: undefined,
          e: created?.id,
        }),
      });
    } else if (change) close();
  }
  return (
    <aside className="sheet on" aria-label={m.add_to({ type: type.name })}>
      <SheetHead title={m.add_to({ type: type.name })} />
      <div className="sh-b">
        <EntryForm
          key={typeId}
          fields={fields}
          initial={{}}
          seed={start}
          submitLabel={canApply(space.role) ? m.add() : m.propose_submit()}
          onSubmit={create}
          onCancel={close}
        />
      </div>
    </aside>
  );
}

/**
 * « Déplacer vers… » (spec 021): another collection, and the entry's values in its fields, kept
 * where the key and kind match. One Change `entry.move`: same entry, same id, undoable.
 */
function MoveForm({
  entry,
  from,
  onDone,
  onCancel,
}: Readonly<{ entry: Entry; from: Type; onDone: () => void; onCancel: () => void }>) {
  const { space, structure, submit } = useConsole();
  const choices = structure.types.filter((t) => t.id !== from.id);
  const [typeId, setTypeId] = useState(choices[0]?.id ?? '');
  const to = choices.find((t) => t.id === typeId);
  const where = (t: Type) => {
    const app = structure.apps.find((a) => a.id === t.appId);
    return app ? `${app.name} · ${t.name}` : t.name;
  };
  if (!to)
    return (
      <div className="range">
        <p className="muted">{m.entry_move_nowhere()}</p>
        <div className="acts">
          <button className="btn sm ghost" type="button" onClick={onCancel}>
            {m.close()}
          </button>
        </div>
      </div>
    );
  async function move(values: Record<string, unknown>) {
    const kept = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null));
    const change = await submit(
      { ops: [{ op: 'entry.move', entry: entry.id, type: to!.id, values: kept }] },
      m.toast_entry_moved({ where: where(to!) }),
    );
    if (change) onDone();
  }
  return (
    <div className="range">
      <label className="field">
        <span>{m.entry_move_to()}</span>
        <select className="finp" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          {choices.map((t) => (
            <option key={t.id} value={t.id}>
              {where(t)}
            </option>
          ))}
        </select>
      </label>
      <EntryForm
        key={to.id}
        fields={to.fields}
        initial={{}}
        seed={carried(from.fields, to.fields, entry.values)}
        submitLabel={canApply(space.role) ? m.entry_move_submit() : m.propose_submit()}
        onSubmit={move}
        onCancel={onCancel}
      />
    </div>
  );
}

/**
 * Values read or deduced, each with where it comes from (spec 026): the person says it is right, in
 * one Change that keeps the source, or corrects it, which makes it their own word.
 */
function Unsure({
  entry,
  fields,
  writes,
  onDone,
}: Readonly<{ entry: Entry; fields: Field[]; writes: boolean; onDone: () => void }>) {
  const { submit } = useConsole();
  const [fixing, setFixing] = useState<string | null>(null);
  async function confirm(keys: string[]) {
    const change = await submit(
      { ops: [{ op: 'entry.confirm', entry: entry.id, keys }] },
      m.toast_confirmed({ count: keys.length }),
    );
    if (change) onDone();
  }
  async function fix(patch: Record<string, unknown>) {
    if (!Object.keys(patch).length) return setFixing(null);
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: patch }] },
      m.toast_corrected(),
    );
    if (change) {
      setFixing(null);
      onDone();
    }
  }
  return (
    <div className="unsure">
      <div className="sh-sec">
        <Icon name="i-eye" />
        {m.unsure_title({ count: fields.length })}
        <span className="sp" />
        {writes && fields.length > 1 ? (
          <button
            className="btn sm ghost"
            type="button"
            onClick={() => void confirm(fields.map((f) => f.key))}
          >
            {m.unsure_all()}
          </button>
        ) : null}
      </div>
      {fields.map((f) => {
        const how = entry.provenance[f.key]!;
        return fixing === f.key ? (
          <EntryForm
            key={f.key}
            fields={[f]}
            initial={entry.values}
            submitLabel={m.unsure_fix_save()}
            onSubmit={fix}
            onCancel={() => setFixing(null)}
          />
        ) : (
          <div key={f.key} className="unsure-it">
            <div className="body">
              <span className="lbl">{f.label}</span>
              <b className={isNumeric(f) ? 'num' : ''}>{formatValue(f, entry.values[f.key])}</b>
              <small>
                {how.how === 'read'
                  ? how.from
                    ? m.prov_read_from({ source: how.from })
                    : m.prov_read()
                  : m.prov_deduced()}
                {how.quote ? ` · « ${how.quote} »` : ''}
              </small>
            </div>
            {writes ? (
              <div className="acts">
                <button className="btn sm" type="button" onClick={() => void confirm([f.key])}>
                  <Icon name="i-check" />
                  {m.unsure_ok()}
                </button>
                <button className="btn sm ghost" type="button" onClick={() => setFixing(f.key)}>
                  <Icon name="i-pen" />
                  {m.unsure_fix()}
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * What the entry was before it was sorted (audit 028): the first move of its history keeps the
 * collection it came from and its values then, so the person sees their own words beside what
 * was understood, who sorted it and when. Nothing shows for an entry never moved.
 */
function Origin({ history }: Readonly<{ history: Change[] }>) {
  const { structure, viewer } = useConsole();
  const moves = history.filter(
    (h) => h.state === 'applied' && h.effects.some((e) => e.kind === 'entry.moved'),
  );
  const first = moves.at(-1);
  const effect = first?.effects.find((e) => e.kind === 'entry.moved') as
    (Effect & { from?: string; before?: { values?: Record<string, unknown> } }) | undefined;
  if (!first || !effect) return null;
  const from = typeById(structure, effect.from ?? null);
  const values = effect.before?.values ?? {};
  const lines = fieldsOf(from)
    .map((f) => ({ f, text: formatValue(f, values[f.key] as Value | undefined) }))
    .filter((l) => l.text);
  return (
    <section className="origin" aria-label={m.origin_title()}>
      <div className="origin-h">
        <b>{m.origin_title()}</b>
        <small>{from ? m.origin_in({ name: from.name }) : null}</small>
      </div>
      {lines.map(({ f, text }) => (
        <p key={f.key}>
          {lines.length > 1 ? <span className="muted">{f.label} : </span> : null}
          {text}
        </p>
      ))}
      <small className="muted">
        {m.origin_sorted({ who: whoOf(first, viewer.email), when: formatTime(first.createdAt) })}
        {first.said ? ` · « ${first.said} »` : ''}
      </small>
    </section>
  );
}

/**
 * What points to this entry (spec 029): the other side of each link, read without being stored, so a
 * group shows its lines, a person their tasks. Each entry opens in this sheet.
 */
function LinkedHereList({ groups }: Readonly<{ groups: LinkedHere[] }>) {
  const { structure } = useConsole();
  const navigate = useNavigate();
  const shown = groups.filter((g) => typeById(structure, g.typeId));
  if (!shown.length) return null;
  return (
    <section className="linked-here" aria-label={m.linked_here_title()}>
      <h4 className="sec-h">{m.linked_here_title()}</h4>
      {shown.map((g) => {
        const type = typeById(structure, g.typeId)!;
        const field = type.fields.find((f) => f.key === g.field);
        return (
          <div className="lh-group" key={`${g.typeId}:${g.field}`}>
            <span className="lh-from muted">
              {m.linked_here_from({ type: type.name, field: field?.label ?? g.field })}
              <b className="num">{g.entries.length}</b>
            </span>
            <ul>
              {g.entries.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    className="lh-entry"
                    onClick={() =>
                      void navigate({
                        to: '.',
                        search: (prev: Record<string, unknown>) => ({ ...prev, e: e.id }),
                      })
                    }
                  >
                    {e.title || m.entry_untitled()}
                    <Icon name="i-chev" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
