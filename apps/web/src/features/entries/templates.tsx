import { useState } from 'react';
import { fillTemplate, ME } from '@trame/contracts';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import {
  canApply,
  canPropose,
  isComputed,
  type Entry,
  type Field,
  type Template,
  type Type,
  type Value,
} from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { dayText } from '@/features/fields/index.ts';
import { EntryForm } from './EntryForm.tsx';
import { formatValue, titleOf } from '@/shared/words/format.ts';
import { iso } from '@/shared/words/time.ts';
import { keyFrom } from '@/shared/words/views.ts';
import * as m from '@/paraglide/messages.js';

/** What a template may hold: not what Trame computes, a file, or a text no two entries share. */
const holds = (f: Field) => !isComputed(f) && f.kind !== 'file' && !(f.kind === 'text' && f.unique);

const swap = (value: Value, from: string, to: string): Value =>
  Array.isArray(value)
    ? (value as string[]).map((v) => (v === from ? to : v))
    : value === from
      ? to
      : value;

/** The values an entry starts with from a template, today, for the person who adds it. */
export function filled(type: Type, template: Template, me: string): Record<string, Value> {
  const values = fillTemplate(type.fields, template.values, {
    today: iso(new Date()),
    locale: getLocale(),
  }) as Record<string, Value>;
  for (const f of type.fields)
    if (f.kind === 'person' && values[f.key] !== undefined)
      values[f.key] = swap(values[f.key]!, ME, me);
  return values;
}

/** An entry as a template: its dates counted from the day it was added, its author as « me ». */
export function templateFrom(type: Type, entry: Entry, me: string): Omit<Template, 'key'> {
  const added = Date.parse(iso(new Date(entry.createdAt)));
  const values: Record<string, Value> = {};
  for (const f of type.fields.filter(holds)) {
    const value = entry.values[f.key];
    if (value === undefined) continue;
    values[f.key] =
      f.kind === 'date'
        ? String(value).replace(/\d{4}-\d{2}-\d{2}/g, (day) => {
            const days = Math.round((Date.parse(day) - added) / 86_400_000);
            // Too far to be about the day it was added: the date itself is kept.
            const near = Math.abs(days) <= 999;
            const signed = days < 0 ? String(days) : `+${days}`;
            return near ? `today${days === 0 ? '' : signed}` : day;
          })
        : f.kind === 'person'
          ? swap(value, me, ME)
          : value;
  }
  return { name: titleOf(entry).slice(0, 60), values };
}

/** Writes a template, new or changed: one Change on its collection, undoable. */
export function TemplateForm({
  type,
  start,
  onDone,
}: Readonly<{
  type: Type;
  start: Omit<Template, 'key'> & { key?: string };
  onDone: () => void;
}>) {
  const { space, submit } = useConsole();
  const [name, setName] = useState(start.name);
  async function save(patch: Record<string, unknown>) {
    const values = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== null),
    ) as Record<string, Value>;
    const key = start.key ?? keyFrom(name, new Set(type.templates.map((t) => t.key)));
    const next = { key, name: name.trim(), values };
    const templates = start.key
      ? type.templates.map((t) => (t.key === key ? next : t))
      : [...type.templates, next];
    const change = await submit(
      { ops: [{ op: 'type.update', type: type.id, values: { templates } }] },
      m.toast_template_saved({ name: next.name }),
    );
    if (change) onDone();
  }
  return (
    <EntryForm
      fields={type.fields.filter(holds)}
      initial={{}}
      seed={start.values}
      relative
      head={
        <>
          <label className="field">
            <span>{m.template_name()}</span>
            <input
              className="finp"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <p className="muted tpl-hint">{m.template_hint()}</p>
        </>
      }
      submitLabel={canApply(space.role) ? m.template_save() : m.propose_submit()}
      onSubmit={save}
      onCancel={onDone}
    />
  );
}

/** The templates of a collection, in its structure. */
export function Templates({ type }: Readonly<{ type: Type }>) {
  const { space, structure, submit } = useConsole();
  const [editing, setEditing] = useState<Template | 'new' | null>(null);
  const writes = canPropose(space.role);
  const people = [{ id: ME, name: m.person_me(), email: '', photo: null }, ...structure.people];
  const said = (t: Template) =>
    type.fields
      .flatMap((f) => {
        const value = t.values[f.key];
        if (value === undefined) return [];
        const text =
          f.kind === 'date' ? dayText(String(value)) : formatValue(f, value, people).slice(0, 60);
        return [`${f.label} : ${text}`];
      })
      .join(' · ');
  const remove = (t: Template) =>
    submit(
      {
        ops: [
          {
            op: 'type.update',
            type: type.id,
            values: { templates: type.templates.filter((x) => x.key !== t.key) },
          },
        ],
      },
      m.toast_template_removed({ name: t.name }),
    );
  return (
    <section className="tpls" aria-label={m.templates()}>
      <div className="sec-h">
        <h3>{m.templates()}</h3>
        <span className="n">{type.templates.length}</span>
      </div>
      <p className="muted tpl-hint">{m.templates_what()}</p>
      {type.templates.map((t) =>
        editing !== 'new' && editing?.key === t.key ? (
          <div className="tpl-ed" key={t.key}>
            <TemplateForm type={type} start={t} onDone={() => setEditing(null)} />
          </div>
        ) : (
          <div className="tpl" key={t.key}>
            <Icon name="i-copy" />
            <div className="body">
              <b>{t.name}</b>
              <small className="muted">{said(t) || m.template_empty()}</small>
            </div>
            {writes ? (
              <>
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={m.template_edit({ name: t.name })}
                  title={m.template_edit({ name: t.name })}
                  onClick={() => setEditing(t)}
                >
                  <Icon name="i-pen" />
                </button>
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={m.template_remove({ name: t.name })}
                  title={m.template_remove({ name: t.name })}
                  onClick={() => void remove(t)}
                >
                  <Icon name="i-x" />
                </button>
              </>
            ) : null}
          </div>
        ),
      )}
      {editing === 'new' ? (
        <div className="tpl-ed">
          <TemplateForm
            type={type}
            start={{ name: '', values: {} }}
            onDone={() => setEditing(null)}
          />
        </div>
      ) : writes ? (
        <button className="btn sm ghost" type="button" onClick={() => setEditing('new')}>
          <Icon name="i-plus" />
          {m.template_one()}
        </button>
      ) : null}
    </section>
  );
}
