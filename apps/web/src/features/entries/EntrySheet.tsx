import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import {
  canApply,
  canPropose,
  type Change,
  type Entry,
  type Field,
  type Type,
} from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { LongText, tickLine } from '@/features/writing/index.ts';
import { Reminders } from './Reminders.tsx';
import { Clashes, useOrigin } from '@/features/follows/index.ts';
import { LinkedHere, type LinkedGroup } from './LinkedHere.tsx';
import { EntryButtons } from './EntryButtons.tsx';
import { EntryForm } from './EntryForm.tsx';
import { TemplateForm, templateFrom } from './templates.tsx';
import { SharedEntrySheet } from './SharedEntry.tsx';
import { ShareModal } from '@/features/shares/index.ts';
import {
  formatTime,
  summaryOf,
  titleOf,
  relative,
  typeById,
  VIA_TEXT,
  whoOf,
} from '@/shared/words/format.ts';
import { EntryMail } from '@/features/mail/index.ts';
import { dateOf, namesSomeone } from '@trame/contracts';
import { SomeoneMark, useCover } from '@/features/fields/index.ts';
import { EntryOrigin } from './EntryOrigin.tsx';
import { FileField } from '@/features/files/index.ts';
import { HolderMark, holderOfType } from '@/shared/words/holders.tsx';
import { MoveForm } from './MoveForm.tsx';
import { PartsPaper, partsOf } from './PartsPaper.tsx';
import { SharePart, splitOf } from './SharePart.tsx';
import { CameFrom } from './CameFrom.tsx';
import { RecordField, RecordHead, stepsOf, Way, type Gesture } from './Record.tsx';
import { SheetHead, useClose } from '@/shared/ui/SheetHead.tsx';
import { Unsure } from './Unsure.tsx';
import * as m from '@/paraglide/messages.js';

const fieldsOf = (type: Type | null): Field[] => type?.fields ?? [];

interface SheetData {
  entry: Entry;
  deleted: boolean;
  history: Change[];
  linkedHere?: LinkedGroup[];
  linked?: { id: string; title: string }[];
}

/** The sheet of an entry, or of what is shared of it (spec 086). */
export function EntrySheet({ id }: Readonly<{ id: string }>) {
  return useConsole().space.shared ? <SharedEntrySheet id={id} /> : <OwnEntrySheet id={id} />;
}

/**
 * The sheet of an entry (spec 121): its name, where it stands, its values changed in place, what it is
 * linked to, where it comes from and its history.
 */
function OwnEntrySheet({ id }: Readonly<{ id: string }>) {
  const { viewer, space, structure, files, submit, revision } = useConsole();
  const close = useClose();
  const cover = useCover();
  const [big, setBig] = useState(false);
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
  const { entry, history, deleted, linkedHere = [], linked = [] } = data;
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
      {
        // Its parts go with it, and come back with it.
        ops: [
          ...(made ? (linkedHere.find((g) => g.typeId === made.list.id)?.entries ?? []) : []),
          entry,
        ].map((e) => ({ op: 'entry.delete', entry: e.id })),
      },
      m.toast_entry_deleted(),
    );
    if (change?.state === 'applied') close();
  }

  const may = !deleted && canPropose(space.role);
  const title = fields.find((f) => f.key === 'title');
  const made = type && partsOf(structure.types, type.id);
  const split = splitOf(fields);
  // The figure its parts add up to, or that is shared, stands at the top (spec 140).
  const whole = fields.find((f) => f.key === (made?.link.parts.total ?? split?.split.of));
  const apart = [title, whole, split, fields.find((f) => f.key === split?.split.settled)];
  const steps = stepsOf(fields);
  const placed = dateOf(fields);
  const when = placed && entry.values[placed.key];
  // A receipt is read on its paper, not shown as a picture of the amount.
  const picture = made?.link.parts.from ? null : cover(fields, entry)?.src;
  const sheet = editing || moving || modelling;
  const gestures: Gesture[] = [
    ...(may && !sheet
      ? [{ icon: 'i-pen' as const, name: m.record_all(), act: () => setEditing(true) }]
      : []),
    ...(!deleted && space.role === 'owner'
      ? [{ icon: 'i-users' as const, name: m.share_entry(), act: () => setSharing(true) }]
      : []),
    ...(may && type && !sheet
      ? [
          { icon: 'i-merge' as const, name: m.entry_move(), act: () => setMoving(true) },
          { icon: 'i-copy' as const, name: m.template_make(), act: () => setModelling(true) },
        ]
      : []),
  ];
  const reread = () => setVersion((v) => v + 1);

  return (
    <aside className={`sheet on rec${big ? ' big' : ''}`} aria-label={titleOf(entry)}>
      <RecordHead
        id={entry.id}
        ready={data}
        path={[app?.name, type?.name].filter((n, i, all) => n && all.indexOf(n) === i).join(', ')}
        gestures={gestures}
      />
      {sharing ? (
        <ShareModal
          parts={[{ kind: 'entry', target: entry.id, name: titleOf(entry) }]}
          onClose={() => setSharing(false)}
        />
      ) : null}
      <div className="sh-b">
        <div className="rec-a">
          {picture ? <img className="rec-p" src={picture} alt="" /> : null}
          <div className="rec-n">
            {!type || picture ? null : namesSomeone(type, structure.looks) ? (
              <SomeoneMark entry={entry} fields={fields} />
            ) : (
              <HolderMark holder={holderOfType(structure, type)} big />
            )}
            <div>
              {title ? (
                <RecordField big entry={entry} field={title} writes={may} linked={linked}>
                  {titleOf(entry)}
                </RecordField>
              ) : (
                <h2>{titleOf(entry)}</h2>
              )}
              <p>
                {deleted
                  ? m.entry_deleted()
                  : typeof when === 'string'
                    ? relative(when)
                    : type?.name}
              </p>
            </div>
          </div>
          {whole && !editing ? (
            <dl className="rec-f rec-sum">
              <RecordField entry={entry} field={whole} writes={may} linked={linked} />
            </dl>
          ) : null}
          {steps && !editing ? (
            <Way field={steps} entry={entry} writes={may} onDone={reread} />
          ) : null}
          {type && !deleted && !editing ? (
            <EntryButtons id={entry.id} type={type} onDone={reread} />
          ) : null}
          <CameFrom
            id={entry.id}
            origins={found?.origins ?? []}
            writes={may}
            receipt={Boolean(
              made &&
              linkedHere.some((g) => g.field === made.link.key && g.typeId === made.list.id),
            )}
            onApart={again}
          />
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
              <dl className="rec-f">
                {shortFields
                  .filter((f) => !apart.includes(f) && f !== steps)
                  .map((f) => (
                    <RecordField key={f.key} entry={entry} field={f} writes={may} linked={linked} />
                  ))}
              </dl>
              {fields
                .filter((f) => f.kind === 'text' && f.long && entry.values[f.key] !== undefined)
                .map((f) => (
                  <div key={f.key} className="long-block">
                    <h3>{f.label}</h3>
                    <div className="longtxt">
                      <LongText
                        text={String(entry.values[f.key])}
                        onTick={may ? (line) => tick(f.key, line) : undefined}
                      />
                    </div>
                  </div>
                ))}
              {unsure.length ? (
                <Unsure entry={entry} fields={unsure} writes={may} onDone={reread} />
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
                .filter((f) => f.kind === 'file' && f.key !== made?.link.parts.from)
                .map((f) => (
                  <FileField key={f.key} field={f} entry={entry} writes={may} onChanged={reread} />
                ))}
              {made && type ? (
                <PartsPaper
                  entry={entry}
                  type={type}
                  {...made}
                  group={linkedHere.find(
                    (g) => g.typeId === made.list.id && g.field === made.link.key,
                  )}
                  writes={may}
                  onDone={reread}
                />
              ) : null}
              {split && type ? (
                <SharePart entry={entry} type={type} field={split} writes={may} onDone={reread} />
              ) : null}
            </>
          )}
          {moving && type ? (
            <MoveForm
              entry={entry}
              from={type}
              onDone={() => {
                setMoving(false);
                reread();
              }}
              onCancel={() => setMoving(false)}
            />
          ) : null}
          {modelling && type ? (
            <div className="range">
              <TemplateForm
                type={type}
                start={templateFrom(type, entry, viewer.id)}
                onDone={() => setModelling(false)}
              />
            </div>
          ) : null}
        </div>
        <div className="rec-b">
          {deleted ? null : <EntryMail id={entry.id} />}
          <LinkedHere id={entry.id} typeId={entry.typeId} groups={linkedHere} writes={!deleted} />
          {type && !deleted && !editing ? <Reminders entry={entry} type={type} /> : null}
          <EntryOrigin history={history} />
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
        </div>
        <div className="rec-e">
          <button
            className="btn sm dk-only"
            type="button"
            aria-pressed={big}
            onClick={() => setBig(!big)}
          >
            {big ? m.record_small() : m.record_big()}
          </button>
          {may && !editing ? (
            <button className="btn sm ghost danger" type="button" onClick={remove}>
              {canApply(space.role) ? m.record_delete() : m.entry_delete_propose()}
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
