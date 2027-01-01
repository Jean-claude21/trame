import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { BRANDS, Icon } from '@trame/design';
import {
  call,
  canApply,
  canPropose,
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
import { LongText } from './TextEditor.tsx';
import { tickLine } from './writing.ts';
import { Reminders } from './Reminders.tsx';
import { Clashes } from './Clashes.tsx';
import { useOrigin } from './follows.ts';
import { LinkedHere, type LinkedGroup } from './LinkedHere.tsx';
import { EntryButtons } from './EntryButtons.tsx';
import { EntryForm } from './EntryForm.tsx';
import { carried, defaultsOf } from './FieldInput.tsx';
import { filled, TemplateForm, templateFrom } from './templates.tsx';
import { LinkCard } from './previews.tsx';
import { ValueView } from './ValueView.tsx';
import { SharedEntrySheet } from '@/shares/SharedEntry.tsx';
import { ShareModal } from '@/shares/ShareModal.tsx';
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
import { TypeOptions } from './TypeOptions.tsx';
import { EntryMail } from '@/mail/index.ts';
import * as m from '@/paraglide/messages.js';

const fieldsOf = (type: Type | null): Field[] => type?.fields ?? [];

export function useClose() {
  const navigate = useNavigate();
  return () =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        e: undefined,
        add: undefined,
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

interface SheetData {
  entry: Entry;
  deleted: boolean;
  history: Change[];
  linkedHere?: LinkedGroup[];
}

/** The sheet of an entry, or of what is shared of it (spec 086). */
export function EntrySheet({ id }: Readonly<{ id: string }>) {
  return useConsole().space.shared ? <SharedEntrySheet id={id} /> : <OwnEntrySheet id={id} />;
}

/** The sheet of an entry (mockup `sheetEntry`): values, provenance, history; edit and delete. */
function OwnEntrySheet({ id }: Readonly<{ id: string }>) {
  const { viewer, space, structure, files, submit, revision } = useConsole();
  const close = useClose();
  const [data, setData] = useState<SheetData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [modelling, setModelling] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [version, setVersion] = useState(0);
  const [found, again] = useOrigin(id, revision);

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
  /** Ticks a step of a text without opening the form: a Change like any other. */
  const tick = async (key: string, line: number) => {
    const values = { [key]: tickLine(String(entry.values[key]), line) };
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values }] },
      m.toast_entry_saved(),
    );
    if (change) setVersion((v) => v + 1);
  };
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
        {!editing && !deleted && space.role === 'owner' ? (
          <button
            className="iconbtn"
            type="button"
            aria-label={m.share_entry()}
            title={m.share_entry()}
            aria-haspopup="dialog"
            onClick={() => setSharing(true)}
          >
            <Icon name="i-users" />
          </button>
        ) : null}
        {sharing ? (
          <ShareModal
            parts={[{ kind: 'entry', target: entry.id, name: titleOf(entry) }]}
            onClose={() => setSharing(false)}
          />
        ) : null}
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
        {type && !deleted && !editing ? (
          <EntryButtons id={entry.id} type={type} onDone={() => setVersion((v) => v + 1)} />
        ) : null}
        {found?.origins.map((o) => (
          <p className="came" key={`${o.tool} ${o.place}`}>
            <Icon name={BRANDS[o.tool]?.icon ?? 'i-plug'} />
            <span>
              {o.gone
                ? m.origin_gone({ tool: o.name })
                : m.origin_from({ tool: o.name, place: o.place })}
            </span>
            {o.link && !o.gone ? (
              <a className="lk" href={o.link} target="_blank" rel="noreferrer">
                {m.origin_open()}
              </a>
            ) : null}
          </p>
        ))}
        {found ? <Clashes clashes={found.clashes} titled={false} onSettled={again} /> : null}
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
                    {f.kind === 'text' &&
                    f.format === 'url' &&
                    typeof entry.values[f.key] === 'string' ? (
                      <LinkCard address={entry.values[f.key] as string} />
                    ) : null}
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
                    <LongText
                      text={String(entry.values[f.key])}
                      onTick={
                        !deleted && canPropose(space.role) ? (line) => tick(f.key, line) : undefined
                      }
                    />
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
        {deleted ? null : <EntryMail id={entry.id} />}
        <LinkedHere id={entry.id} typeId={entry.typeId} groups={linkedHere} writes={!deleted} />
        {type && !deleted && !editing ? <Reminders entry={entry} type={type} /> : null}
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
          ) : modelling ? (
            <div className="range">
              <TemplateForm
                type={type}
                start={templateFrom(type, entry, viewer.id)}
                onDone={() => setModelling(false)}
              />
            </div>
          ) : (
            <div className="acts" style={{ marginTop: 14 }}>
              <button className="btn sm" type="button" onClick={() => setMoving(true)}>
                <Icon name="i-merge" />
                {m.entry_move()}
              </button>
              <button className="btn sm" type="button" onClick={() => setModelling(true)}>
                <Icon name="i-copy" />
                {m.template_make()}
              </button>
            </div>
          )
        ) : null}
        <Origin history={history} />
        <details className="hist-d">
          <summary>{m.changes_count({ count: history.length })}</summary>
          <div className="hist" style={{ marginTop: 10 }}>
            {history.map((h) => (
              <div key={h.id}>
                <b>{whoOf(h, viewer)}</b> · {summaryOf(h, structure, files)}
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
export function AddSheet({ typeId, at }: Readonly<{ typeId: string; at?: string }>) {
  const { viewer, space, structure, submit } = useConsole();
  const close = useClose();
  const navigate = useNavigate();
  const type = typeById(structure, typeId);
  const [from, setFrom] = useState('');
  const template = type?.templates.find((t) => t.key === from);
  // Added from a calendar slot or a column of stages: that field starts there.
  const defaults = defaultsOf(fieldsOf(type), viewer.id);
  const start: Record<string, Value> = {
    ...defaults,
    ...(type && template ? filled(type, template, viewer.id) : {}),
  };
  const [atKey, ...rest] = (at ?? '').split('=');
  const atField = type?.fields.find((f) => f.key === atKey);
  const atValue = rest.join('=');
  if (atField?.kind === 'date' || (atField?.kind === 'choice' && atField.options.includes(atValue)))
    start[atField.key] = atValue;
  // Added from the entry it points to (spec 041).
  if (atField?.kind === 'link' && atValue)
    start[atField.key] = atField.multiple ? [atValue] : atValue;
  if (!type) return null;
  const fields = fieldsOf(type);
  async function create(patch: Record<string, unknown>) {
    const values: Record<string, unknown> = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== null),
    );
    // A starting value the person cleared stays empty: the server would put it back otherwise.
    for (const key of Object.keys(defaults)) if (!(key in values)) values[key] = null;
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
          key={`${typeId}:${from}`}
          fields={fields}
          initial={{}}
          seed={start}
          head={
            type.templates.length ? (
              <label className="field">
                <span>{m.template_start_from()}</span>
                <select className="finp" value={from} onChange={(e) => setFrom(e.target.value)}>
                  <option value="">{m.template_none()}</option>
                  {type.templates.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null
          }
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
          <TypeOptions structure={structure} types={choices} />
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
  const { structure, submit } = useConsole();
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
              <b className={isNumeric(f) ? 'num' : ''}>
                {formatValue(f, entry.values[f.key], structure.people)}
              </b>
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
    .map((f) => ({ f, text: formatValue(f, values[f.key] as Value | undefined, structure.people) }))
    .filter((l) => l.text);
  return (
    <section className="came" aria-label={m.origin_title()}>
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
        {m.origin_sorted({ who: whoOf(first, viewer), when: formatTime(first.createdAt) })}
        {first.said ? ` · « ${first.said} »` : ''}
      </small>
    </section>
  );
}
