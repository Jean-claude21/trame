import { useState } from 'react';
import { Icon } from '@trame/design';
import {
  type Field,
  type Type,
  type Structure,
  isRequired,
  canApply,
} from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { ROLLUP_NAME, SAME_SPAN } from './RollupSettings.tsx';
import { ListLook } from '@/shared/ui/ListLook.tsx';
import * as m from '@/paraglide/messages.js';

/** A change waiting in the editor until « Appliquer » (mockup `S.spend`). */
export type Pending =
  | { op: 'add'; field: Field }
  | { op: 'edit'; key: string; field: Field }
  | { op: 'remove'; key: string };

/** The type as it will be once the waiting changes apply. */
export function nextOf(type: Type, pending: Pending[]): { fields: Field[] } {
  let fields = type.fields.map((f) => {
    const edit = [...pending].reverse().find((p) => p.op === 'edit' && p.key === f.key);
    return edit && edit.op === 'edit' ? edit.field : f;
  });
  fields = fields.filter((f) => !pending.some((p) => p.op === 'remove' && p.key === f.key));
  fields = [...fields, ...pending.flatMap((p) => (p.op === 'add' ? [p.field] : []))];
  return { fields };
}

/** What a field's settings say, its rules first (spec 035). */
export function setting(field: Field, structure: Structure, own: Field[]): string {
  return [
    field.key !== 'title' && isRequired(field) ? m.field_required() : '',
    field.kind === 'text' && field.unique ? m.field_unique() : '',
    kindSetting(field, structure, own),
    ...('atLeast' in field && field.atLeast !== undefined ? [`≥ ${field.atLeast}`] : []),
    ...('atMost' in field && field.atMost !== undefined ? [`≤ ${field.atMost}`] : []),
  ]
    .filter(Boolean)
    .join(' · ');
}

function kindSetting(field: Field, structure: Structure, own: Field[]): string {
  if (field.kind === 'date')
    return [
      field.deadline ? m.field_deadline() : '',
      field.time ? m.field_time() : '',
      field.end ? m.field_end() : '',
    ]
      .filter(Boolean)
      .join(' · ');
  if (field.kind === 'text' && field.long) return m.field_long();
  if (field.kind === 'money') return field.currency;
  if (field.kind === 'choice')
    return field.options.slice(0, 3).join(', ') + (field.options.length > 3 ? '…' : '');
  if (field.kind === 'formula') return field.expr;
  if (field.kind === 'rollup') {
    // The field it reads, by its name in the collection it reads from.
    const link = own.find((f) => f.key === field.from.link);
    const fromId = field.from.type ?? (link?.kind === 'link' ? link.target : undefined);
    const from = structure.types.find((t) => t.id === fromId);
    const of = from?.fields.find((f) => f.key === field.of)?.label ?? field.of;
    return [
      ROLLUP_NAME[field.op](),
      of,
      field.from.during ? SAME_SPAN[field.from.during.span]() : '',
      field.where?.rules.length ? m.rollup_conditions() : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return '';
}

/** What a collection is: its name, its other names, what it is for (spec 035). The AI reads them. */
export function About({
  type,
  count,
  writes,
}: Readonly<{ type: Type; count: number; writes: boolean }>) {
  const { space, submit } = useConsole();
  const [draft, setDraft] = useState<{
    name: string;
    aliases: string;
    description: string;
  } | null>(null);
  const said = [
    type.aliases.length ? m.type_aliases_said({ names: type.aliases.join(', ') }) : '',
    m.type_entries_count({ count }),
  ];
  if (!draft)
    return (
      <div className="about">
        <ListLook type={type} />
        <p>
          {type.description ? <span className="about-d">{type.description}</span> : null}
          {said.filter(Boolean).join(' · ')}
        </p>
        {writes ? (
          <button
            className={type.description ? 'iconbtn' : 'btn sm ghost'}
            type="button"
            aria-label={m.type_about_edit({ name: type.name })}
            title={m.type_about_edit({ name: type.name })}
            onClick={() =>
              setDraft({
                name: type.name,
                aliases: type.aliases.join(', '),
                description: type.description,
              })
            }
          >
            <Icon name="i-pen" />
            {type.description ? null : m.type_about_say()}
          </button>
        ) : null}
      </div>
    );
  async function save(event: React.FormEvent) {
    event.preventDefault();
    const { name, aliases, description } = draft!;
    const names = [...new Set(aliases.split(',').map((a) => a.trim()))].filter(Boolean);
    const change = await submit(
      {
        ops: [
          {
            op: 'type.update',
            type: type.id,
            values: { name: name.trim(), aliases: names, description: description.trim() },
          },
        ],
      },
      m.toast_type_saved({ name: name.trim() }),
    );
    if (change) setDraft(null);
  }
  return (
    <form className="form about-form" onSubmit={save}>
      <label className="field">
        <span>{m.type_name()}</span>
        <input
          className="finp"
          required
          maxLength={60}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>
      <label className="field">
        <span>{m.type_aliases()}</span>
        <input
          className="finp"
          value={draft.aliases}
          placeholder={m.type_aliases_hint()}
          onChange={(e) => setDraft({ ...draft, aliases: e.target.value })}
        />
      </label>
      <label className="field">
        <span>{m.type_description()}</span>
        <textarea
          className="finp"
          rows={3}
          maxLength={400}
          value={draft.description}
          placeholder={m.type_description_hint()}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </label>
      <div className="acts">
        <button className="btn sm pri" type="submit">
          {canApply(space.role) ? m.save() : m.propose_submit()}
        </button>
        <button className="btn sm ghost" type="button" onClick={() => setDraft(null)}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );
}
