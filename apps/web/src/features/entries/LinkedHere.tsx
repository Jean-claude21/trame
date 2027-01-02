import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { dateOf, doneOf, isDone, stageOf } from '@trame/contracts';
import { canPropose, type Field, type Type, type Value } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatWhen, typeById } from '@/shared/words/format.ts';
import { Mark, wornByType } from '@/shared/words/looks.tsx';
import { needsForm } from '@/shared/words/views.ts';
import * as m from '@/paraglide/messages.js';

/** The entries whose link points to this one (spec 029), per collection and link field. */
export interface LinkedGroup {
  typeId: string;
  field: string;
  entries: LinkedEntry[];
  total: number;
}
interface LinkedEntry {
  id: string;
  title: string;
  values: Record<string, Value>;
}
type LinkField = Extract<Field, { kind: 'link' }>;

/**
 * What points to this entry: the other side of each link, read without being stored (spec 029), and
 * worked on right here (spec 041): add by name, tick, see how many are done. Collections that could
 * point here and do not yet are one button each.
 */
export function LinkedHere({
  id,
  typeId,
  groups,
  writes,
}: Readonly<{ id: string; typeId: string; groups: LinkedGroup[]; writes: boolean }>) {
  const { space, structure } = useConsole();
  const navigate = useNavigate();
  const [opened, setOpened] = useState<string[]>([]);
  const may = writes && canPropose(space.role);
  // The parts of an amount are on its receipt (spec 140).
  const asParts = (type: Type | null, key: string) =>
    type?.fields.some((f) => f.key === key && f.kind === 'link' && f.parts) ?? false;
  const known = groups.filter((g) => {
    const type = typeById(structure, g.typeId);
    return type && !asParts(type, g.field);
  });
  // Links that could point here and hold nothing yet.
  const others = structure.types.flatMap((type) =>
    type.fields
      .filter((f): f is LinkField => f.kind === 'link' && f.target === typeId && !f.parts)
      .filter((f) => !known.some((g) => g.typeId === type.id && g.field === f.key))
      .map((field) => ({ type, field, key: `${type.id}:${field.key}` })),
  );
  const shown = [
    ...known,
    ...others
      .filter((o) => opened.includes(o.key))
      .map((o) => ({ typeId: o.type.id, field: o.field.key, entries: [], total: 0 })),
  ];
  const offered = may ? others.filter((o) => !opened.includes(o.key)) : [];
  if (!shown.length && !offered.length) return null;
  const openForm = (type: Type, field: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        e: undefined,
        add: type.id,
        at: `${field}=${id}`,
      }),
    });
  return (
    <section className="linked-here" aria-label={m.record_tied()}>
      <h4 className="sec-h">{m.record_tied()}</h4>
      {shown.map((g) => (
        <Group
          key={`${g.typeId}:${g.field}`}
          to={id}
          group={g}
          type={typeById(structure, g.typeId)!}
          writes={may}
          start={opened.includes(`${g.typeId}:${g.field}`)}
          onForm={openForm}
        />
      ))}
      {offered.length ? (
        <div className="facts">
          {offered.map(({ type, field, key }) => (
            <button
              key={key}
              className="btn sm ghost"
              type="button"
              title={m.linked_here_from({ type: type.name, field: field.label })}
              onClick={() =>
                needsForm(type) ? openForm(type, field.key) : setOpened([...opened, key])
              }
            >
              <Icon name="i-plus" />
              {type.name}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function Group({
  to,
  group,
  type,
  writes,
  start,
  onForm,
}: Readonly<{
  to: string;
  group: LinkedGroup;
  type: Type;
  writes: boolean;
  start: boolean;
  onForm: (type: Type, field: string) => void;
}>) {
  const { submit, structure } = useConsole();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  // What was just ticked shows at once; the reading that follows takes over.
  const [said, setSaid] = useState<Record<string, Value>>({});
  useEffect(() => setSaid({}), [group.entries]);
  const input = useRef<HTMLInputElement>(null);
  const field = type.fields.find((f) => f.key === group.field);
  const link = field?.kind === 'link' ? field : null;
  const done = doneOf(type.fields);
  const stage = done ?? stageOf(type.fields);
  const placed = dateOf(type.fields);
  const valuesOf = (e: LinkedEntry) =>
    stage && e.id in said ? { ...e.values, [stage.key]: said[e.id]! } : e.values;
  const dayOf = (e: LinkedEntry) => (placed ? String(e.values[placed.key] ?? '') : '');
  // By date, the undated last, each kept in the order it was made.
  const rows = [...group.entries].reverse().sort((a, b) => {
    const [x, y] = [dayOf(a), dayOf(b)];
    return x && y ? x.localeCompare(y) : Number(!x) - Number(!y);
  });
  const finished = done ? rows.filter((e) => isDone(done, valuesOf(e))).length : 0;
  const whole = group.total === rows.length;

  async function set(entry: LinkedEntry, value: Value) {
    if (!stage) return;
    setSaid((s) => ({ ...s, [entry.id]: value }));
    const change = await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: { [stage.key]: value } }] },
      m.toast_entry_saved(),
    );
    if (change?.state !== 'applied') setSaid({});
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title || !link) return;
    setBusy(true);
    const values = { title, [link.key]: link.multiple ? [to] : to };
    const change = await submit(
      { ops: [{ op: 'entry.create', type: type.id, values }] },
      m.linked_added({ title }),
    );
    setBusy(false);
    if (change) setName('');
    // The next one is typed right after.
    setTimeout(() => input.current?.focus());
  }
  return (
    <div className="lh-group">
      <span className="lh-from muted">
        {m.linked_here_from({ type: type.name, field: field?.label ?? group.field })}
        <b className="num">
          {done && whole && rows.length
            ? m.linked_done({ done: finished, count: rows.length })
            : group.total}
        </b>
        {done && whole && rows.length ? (
          <span className="lh-bar" aria-hidden="true">
            <i style={{ width: `${(finished / rows.length) * 100}%` }} />
          </span>
        ) : null}
      </span>
      <ul>
        {rows.map((e) => {
          const values = valuesOf(e);
          const over = done ? isDone(done, values) : false;
          const title = e.title || m.entry_untitled();
          return (
            <li key={e.id} className={over ? 'over' : undefined}>
              {done?.kind === 'checkbox' ? (
                <input
                  type="checkbox"
                  className="fcheck"
                  checked={over}
                  disabled={!writes}
                  aria-label={m.linked_tick({ field: done.label, title })}
                  onChange={(x) => void set(e, x.target.checked)}
                />
              ) : null}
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
                <Mark worn={wornByType(structure, type)} />
                <span className="lh-w">
                  <span className="lh-t">{title}</span>
                  {placed && e.values[placed.key] ? (
                    <small className="num">{formatWhen(String(e.values[placed.key]))}</small>
                  ) : null}
                </span>
                <Icon name="i-chev" />
              </button>
              {stage?.kind === 'choice' ? (
                <select
                  className="finp sm"
                  value={String(values[stage.key] ?? '')}
                  disabled={!writes}
                  aria-label={m.linked_tick({ field: stage.label, title })}
                  onChange={(x) => void set(e, x.target.value)}
                >
                  {values[stage.key] === undefined ? <option value="">—</option> : null}
                  {stage.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : null}
            </li>
          );
        })}
        {whole ? null : (
          <li className="lh-more muted">{m.linked_more({ count: group.total - rows.length })}</li>
        )}
        {writes && link ? (
          <li className="lh-add">
            {needsForm(type) ? (
              <button className="btn sm ghost" type="button" onClick={() => onForm(type, link.key)}>
                <Icon name="i-plus" />
                {m.linked_add({ type: type.name })}
              </button>
            ) : (
              <form onSubmit={add}>
                <Icon name="i-plus" />
                <input
                  ref={input}
                  value={name}
                  maxLength={200}
                  disabled={busy}
                  // Opened by its button, it is ready to type in.
                  autoFocus={start}
                  aria-label={m.linked_add({ type: type.name })}
                  placeholder={m.linked_add({ type: type.name })}
                  title={m.linked_add_hint()}
                  enterKeyHint="done"
                  onChange={(x) => setName(x.target.value)}
                />
                {name.trim() ? (
                  <button className="btn sm" type="submit" disabled={busy}>
                    {m.add()}
                  </button>
                ) : null}
              </form>
            )}
          </li>
        ) : null}
      </ul>
    </div>
  );
}
