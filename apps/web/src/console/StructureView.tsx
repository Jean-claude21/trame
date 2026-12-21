import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon, type IconName } from '@trame/design';
import { canApply, canPropose, type Entry, type Field, type Kind, type Type } from './api.ts';
import { useConsole } from './context.tsx';
import { HolderLink, HolderMark, viewScope, viewsOf, type Holder } from './holders.tsx';
import { keyFrom, stageField, viewKindsFor } from './views.ts';
import * as m from '@/paraglide/messages.js';

type Rule = 'sum' | 'stages';
/** A change waiting in the editor until « Appliquer » (mockup `S.spend`). */
type Pending =
  | { op: 'add'; field: Field }
  | { op: 'rename'; key: string; label: string }
  | { op: 'remove'; key: string }
  | { op: 'rule'; rule: Rule; on: boolean };

const KIND_ICON: Record<Kind, IconName> = {
  text: 'i-note',
  date: 'i-cal',
  money: 'i-wallet',
  number: 'i-note',
  choice: 'i-group',
  file: 'i-file',
  link: 'i-link',
};
const KIND_NAME: Record<Kind, () => string> = {
  text: m.kind_text,
  date: m.kind_date,
  money: m.kind_money,
  number: m.kind_number,
  choice: m.kind_choice,
  file: m.kind_file,
  link: m.kind_link,
};
/** Kinds a field can be created with here (links need a target). */
const NEW_KINDS: Kind[] = ['text', 'date', 'money', 'number', 'choice', 'file'];

const RULES: { rule: Rule; title: () => string; does: () => string; needs: () => string }[] = [
  { rule: 'sum', title: m.rule_sum, does: m.rule_sum_does, needs: m.rule_sum_needs },
  { rule: 'stages', title: m.rule_stages, does: m.rule_stages_does, needs: m.rule_stages_needs },
];

/** The type as it will be once the waiting changes apply. */
function nextOf(type: Type, pending: Pending[]): { fields: Field[]; rules: Type['rules'] } {
  let fields = type.fields.map((f) => {
    const rename = [...pending].reverse().find((p) => p.op === 'rename' && p.key === f.key);
    return rename && rename.op === 'rename' ? { ...f, label: rename.label } : f;
  });
  fields = fields.filter((f) => !pending.some((p) => p.op === 'remove' && p.key === f.key));
  fields = [...fields, ...pending.flatMap((p) => (p.op === 'add' ? [p.field] : []))];
  const rules = { ...type.rules };
  for (const p of pending) if (p.op === 'rule') rules[p.rule] = p.on;
  return { fields, rules };
}

function setting(field: Field): string {
  if (field.kind === 'date' && field.deadline) return m.field_deadline();
  if (field.kind === 'money') return field.currency;
  if (field.kind === 'choice')
    return field.options.slice(0, 3).join(', ') + (field.options.length > 3 ? '…' : '');
  return '';
}

interface Draft {
  label: string;
  kind: Kind;
  options: string;
  deadline: boolean;
}
const EMPTY: Draft = { label: '', kind: 'text', options: '', deadline: false };

/**
 * An app's structure (mockup `V.structure`): its types, their fields and what Trame does with
 * them. Changes wait here with what they touch, then apply together as one Change (undoable).
 */
export function StructureView({ holder, entries }: Readonly<{ holder: Holder; entries: Entry[] }>) {
  const { space, structure, submit } = useConsole();
  const types = holder.types;
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<string | null>(null);
  const [pending, setPending] = useState<Record<string, Pending[]>>({});
  const [menu, setMenu] = useState<string | null>(null);
  const [rename, setRename] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [newType, setNewType] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const writes = canPropose(space.role);
  const type = types.find((t) => t.id === chosen) ?? types[0];
  const waiting = Object.values(pending).flat().length;

  const add = (typeId: string, p: Pending) =>
    setPending((all) => ({ ...all, [typeId]: [...(all[typeId] ?? []), p] }));
  const count = (typeId: string) => entries.filter((e) => e.typeId === typeId).length;
  const filled = (typeId: string, key: string) =>
    entries.filter((e) => e.typeId === typeId && e.values[key] !== undefined).length;

  async function createType() {
    const name = newType?.trim();
    if (!name) return;
    const change = await submit(
      {
        ops: [
          {
            op: 'type.create',
            type: {
              name,
              appId: holder.app?.id ?? null,
              fields: [
                { key: 'title', label: m.field_title(), kind: 'text', long: false, unique: false },
              ],
            },
          },
        ],
      },
      m.toast_type_created({ name }),
    );
    if (change) {
      setNewType(null);
      const id = change.effects.find((e) => e.kind === 'type.created')?.id;
      if (id) setChosen(id);
    }
  }

  /** Puts a collection in an app, or takes it out to stand alone: one Change, undoable. */
  async function place(type: Type, appId: string | null) {
    const change = await submit(
      {
        ops: [
          {
            op: 'type.update',
            type: type.id,
            values: { name: type.name, appId, fields: type.fields },
          },
        ],
      },
      m.toast_collection_placed({ name: type.name }),
    );
    if (change?.state !== 'applied') return;
    if (appId)
      await navigate({
        to: '/s/$space/app/$app/structure',
        params: { space: space.id, app: appId },
      });
    else
      await navigate({
        to: '/s/$space/c/$type/structure',
        params: { space: space.id, type: type.id },
      });
  }

  async function apply() {
    setBusy(true);
    const ops = types
      .filter((t) => pending[t.id]?.length)
      .map((t) => ({
        op: 'type.update' as const,
        type: t.id,
        values: { name: t.name, ...nextOf(t, pending[t.id]!) },
      }));
    // Following stages gives the app its « Étapes » columns at once (mockup), in the same Change.
    const after = types.map((t) =>
      pending[t.id]?.length ? { ...t, ...nextOf(t, pending[t.id]!) } : t,
    );
    const kanban =
      viewKindsFor(after).includes('kanban') &&
      !viewKindsFor(types).includes('kanban') &&
      !viewsOf(structure, holder).some((v) => v.kind === 'kanban');
    const change = await submit(
      {
        ops: kanban
          ? [
              ...ops,
              {
                op: 'view.create',
                view: { ...viewScope(holder), name: m.view_stages(), kind: 'kanban' },
              },
            ]
          : ops,
      },
      m.toast_structure_applied({ count: waiting }),
    );
    setBusy(false);
    if (change) setPending({});
  }

  function addField() {
    if (!type || !draft?.label.trim()) return;
    const taken = new Set(nextOf(type, pending[type.id] ?? []).fields.map((f) => f.key));
    const key = keyFrom(draft.label, taken);
    const label = draft.label.trim();
    const options = draft.options
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    const field: Field =
      draft.kind === 'choice'
        ? { key, label, kind: 'choice', options, multiple: false }
        : draft.kind === 'date'
          ? { key, label, kind: 'date', deadline: draft.deadline }
          : draft.kind === 'money'
            ? { key, label, kind: 'money', currency: 'EUR' }
            : draft.kind === 'number'
              ? { key, label, kind: 'number' }
              : draft.kind === 'file'
                ? { key, label, kind: 'file', multiple: true }
                : { key, label, kind: 'text', long: false, unique: false };
    add(type.id, { op: 'add', field });
    setDraft(null);
  }

  const impact = types.flatMap((t) =>
    (pending[t.id] ?? []).map((p) => {
      const n = count(t.id);
      if (p.op === 'add') return m.impact_add({ label: p.field.label, count: n, type: t.name });
      if (p.op === 'rule')
        return (p.on ? m.impact_rule_on : m.impact_rule_off)({
          rule: RULES.find((r) => r.rule === p.rule)!.title(),
          count: n,
        });
      const field = t.fields.find((f) => f.key === p.key);
      if (p.op === 'rename')
        return m.impact_rename({ from: field?.label ?? p.key, to: p.label, count: n });
      return m.impact_remove({ label: field?.label ?? p.key, count: filled(t.id, p.key) });
    }),
  );

  const next = type ? nextOf(type, pending[type.id] ?? []) : null;
  const rows = type
    ? [
        ...type.fields.map((f) => ({
          field: f,
          renamed: (pending[type.id] ?? []).some((p) => p.op === 'rename' && p.key === f.key),
          removed: (pending[type.id] ?? []).some((p) => p.op === 'remove' && p.key === f.key),
          added: false,
        })),
        ...(pending[type.id] ?? []).flatMap((p) =>
          p.op === 'add' ? [{ field: p.field, renamed: false, removed: false, added: true }] : [],
        ),
      ]
    : [];

  return (
    <>
      <div className="apph">
        <h1>
          <HolderMark holder={holder} />
          {holder.name}{' '}
          <span className="muted" style={{ fontWeight: 500 }}>
            · {m.structure()}
          </span>
        </h1>
        <div className="sp" />
        <HolderLink className="btn sm ghost" space={space.id} holder={holder}>
          <Icon name="i-x" />
          <span className="hm-l">{m.close()}</span>
        </HolderLink>
      </div>
      <div className="pb">
        <div className="typesbar">
          <span className="muted">{m.types()}</span>
          <div className="seg seg-types" role="tablist" aria-label={m.types()}>
            {types.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t === type}
                className={t === type ? 'on' : ''}
                onClick={() => {
                  setChosen(t.id);
                  setMenu(null);
                  setDraft(null);
                }}
              >
                {t.name}
              </button>
            ))}
          </div>
          {canApply(space.role) && type ? (
            <label className="field-inline">
              <span className="muted">{m.collection_in_app()}</span>
              <select
                className="finp"
                value={type.appId ?? ''}
                onChange={(e) => void place(type, e.target.value || null)}
              >
                <option value="">{m.collection_alone()}</option>
                {structure.apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {canApply(space.role) && holder.app ? (
            <button className="btn sm ghost" type="button" onClick={() => setNewType('')}>
              <Icon name="i-plus" />
              {m.type_one()}
            </button>
          ) : null}
        </div>
        <div className="two">
          <div>
            {newType !== null ? (
              <div className="fmenu" style={{ marginBottom: 14 }}>
                <input
                  className="finp"
                  autoFocus
                  value={newType}
                  placeholder={m.type_new_placeholder()}
                  aria-label={m.type_name()}
                  onChange={(e) => setNewType(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void createType())}
                />
                <button className="btn sm pri" type="button" onClick={createType}>
                  {m.type_create()}
                </button>
                <button className="btn sm ghost" type="button" onClick={() => setNewType(null)}>
                  {m.close()}
                </button>
              </div>
            ) : null}
            {type ? (
              <>
                <p className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>
                  {m.type_entries_count({ count: count(type.id) })}
                </p>
                <div className="fields">
                  <div className="fr2 hd">
                    <span />
                    <span>{m.field_one()}</span>
                    <span>{m.field_kind()}</span>
                    <span className="hm">{m.field_setting()}</span>
                    <span />
                  </div>
                  {rows.map(({ field, renamed, removed, added }) => {
                    const label =
                      next?.fields.find((f) => f.key === field.key)?.label ?? field.label;
                    return (
                      <div key={field.key}>
                        <div className={`fr2${removed ? ' removed' : ''}${added ? ' added' : ''}`}>
                          <Icon
                            name={
                              field.kind === 'date' && field.deadline
                                ? 'i-alert'
                                : KIND_ICON[field.kind]
                            }
                          />
                          <b style={{ fontWeight: 550 }}>
                            {removed ? field.label : label}
                            {renamed || removed || added ? (
                              <span className="pendmark">
                                {removed
                                  ? m.pend_removed()
                                  : added
                                    ? m.pend_new()
                                    : m.pend_renamed()}
                              </span>
                            ) : null}
                          </b>
                          <span className="dim">{KIND_NAME[field.kind]()}</span>
                          <span className="hm muted">{setting(field)}</span>
                          {writes && !added && !removed ? (
                            <button
                              className="iconbtn"
                              type="button"
                              aria-label={m.field_options_of({ label })}
                              aria-expanded={menu === field.key}
                              onClick={() => {
                                setMenu(menu === field.key ? null : field.key);
                                setRename(label);
                              }}
                            >
                              <Icon name="i-more" />
                            </button>
                          ) : (
                            <span />
                          )}
                        </div>
                        {menu === field.key ? (
                          <div className="fmenu">
                            <input
                              className="finp"
                              value={rename}
                              aria-label={m.field_new_name()}
                              onChange={(e) => setRename(e.target.value)}
                            />
                            <button
                              className="btn sm"
                              type="button"
                              disabled={!rename.trim() || rename.trim() === label}
                              onClick={() => {
                                add(type.id, {
                                  op: 'rename',
                                  key: field.key,
                                  label: rename.trim(),
                                });
                                setMenu(null);
                              }}
                            >
                              {m.field_rename()}
                            </button>
                            {field.key === 'title' ? (
                              <span className="muted" style={{ fontSize: 12 }}>
                                {m.field_title_stays()}
                              </span>
                            ) : (
                              <button
                                className="btn sm ghost danger"
                                type="button"
                                onClick={() => {
                                  add(type.id, { op: 'remove', key: field.key });
                                  setMenu(null);
                                }}
                              >
                                {m.field_remove_short()}
                              </button>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  {writes ? (
                    draft ? (
                      <>
                        <div className="fr2 new">
                          <Icon name="i-plus" />
                          <input
                            className="finp"
                            autoFocus
                            value={draft.label}
                            placeholder={m.field_name()}
                            aria-label={m.field_name()}
                            onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                          />
                          <select
                            className="finp"
                            value={draft.kind}
                            aria-label={m.field_kind()}
                            onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })}
                          >
                            {NEW_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {KIND_NAME[k]()}
                              </option>
                            ))}
                          </select>
                          <button
                            className="btn sm"
                            type="button"
                            disabled={
                              !draft.label.trim() ||
                              (draft.kind === 'choice' && !draft.options.trim())
                            }
                            onClick={addField}
                          >
                            {m.add()}
                          </button>
                          <button
                            className="iconbtn"
                            type="button"
                            aria-label={m.close()}
                            onClick={() => setDraft(null)}
                          >
                            <Icon name="i-x" />
                          </button>
                        </div>
                        {draft.kind === 'choice' || draft.kind === 'date' ? (
                          <div className="fmenu">
                            {draft.kind === 'choice' ? (
                              <input
                                className="finp"
                                value={draft.options}
                                placeholder={m.field_options()}
                                aria-label={m.field_options()}
                                onChange={(e) => setDraft({ ...draft, options: e.target.value })}
                              />
                            ) : (
                              <label className="check">
                                <input
                                  type="checkbox"
                                  checked={draft.deadline}
                                  onChange={(e) =>
                                    setDraft({ ...draft, deadline: e.target.checked })
                                  }
                                />
                                {m.field_deadline()}
                              </label>
                            )}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="fr2">
                        <span />
                        <button
                          className="btn sm ghost"
                          style={{ justifySelf: 'start' }}
                          type="button"
                          onClick={() => setDraft(EMPTY)}
                        >
                          <Icon name="i-plus" />
                          {m.field_one()}
                        </button>
                      </div>
                    )
                  ) : null}
                </div>

                <h3 className="sh" style={{ margin: '24px 0 10px' }}>
                  {m.rules_title()}
                </h3>
                <div className="toggles">
                  {RULES.map((r) => {
                    const possible =
                      r.rule === 'sum'
                        ? next!.fields.some((f) => f.kind === 'money')
                        : Boolean(stageField({ ...type, fields: next!.fields }));
                    const on = possible && next!.rules[r.rule];
                    return (
                      <div className={`tg${possible ? '' : ' dim-row'}`} key={r.rule}>
                        <div className="body">
                          <b>{r.title()}</b>
                          <small>{possible ? r.does() : r.needs()}</small>
                        </div>
                        <span className="swl">
                          <button
                            className={`sw${on ? '' : ' off'}${possible && writes ? '' : ' dis'}`}
                            type="button"
                            role="switch"
                            aria-checked={on}
                            aria-label={r.title()}
                            disabled={!possible || !writes}
                            onClick={() => add(type.id, { op: 'rule', rule: r.rule, on: !on })}
                          />
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="muted" style={{ fontSize: 12.5, marginTop: 12 }}>
                  {m.rules_more()}
                </p>
              </>
            ) : (
              <div className="empty">{m.app_no_types()}</div>
            )}
          </div>
          <aside className="stack">
            <div className="note" id="impact" aria-live="polite">
              {impact.length ? impact.map((line) => <p key={line}>{line}</p>) : m.impact_hint()}
            </div>
            {writes && waiting ? (
              <>
                <button className="btn pri lg" type="button" disabled={busy} onClick={apply}>
                  {canApply(space.role)
                    ? m.structure_apply({ count: waiting })
                    : m.structure_propose({ count: waiting })}
                </button>
                <button className="btn ghost" type="button" onClick={() => setPending({})}>
                  {m.structure_discard()}
                </button>
              </>
            ) : null}
          </aside>
        </div>
      </div>
    </>
  );
}
