import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { type Entry, canPropose, type Type, isComputed, isRequired, canApply } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { type Holder, HolderMark, HolderLink } from '@/shared/words/holders.tsx';
import { keyFrom } from '@/shared/words/views.ts';
import { type FieldDraft, EMPTY_DRAFT, draftReady, buildField, draftOf, changedField } from './draft.ts';
import { FieldSettings } from './FieldSettings.tsx';
import { KIND_ICON, KIND_NAME, KindSelect } from './KindSelect.tsx';
import { TopicCare } from './TopicCare.tsx';
import { Templates } from '@/features/entries/index.ts';
import * as m from '@/paraglide/messages.js';
import { type Pending, nextOf, About, setting } from './StructureAbout.tsx';

/**
 * An app's structure (mockup `V.structure`): its types, their fields. Changes wait here with what they touch, then apply together as one Change (undoable).
 */
export function StructureView({
  holder,
  entries,
  only,
}: Readonly<{
  holder: Holder;
  entries: Entry[];
  /** The collection shown first, from `?t=`. */
  only?: string;
}>) {
  const { space, structure, submit } = useConsole();
  const types = holder.types;
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<string | null>(only ?? null);
  const [pending, setPending] = useState<Record<string, Pending[]>>({});
  const [menu, setMenu] = useState<string | null>(null);
  const [changing, setChanging] = useState<FieldDraft>(EMPTY_DRAFT);
  const [draft, setDraft] = useState<FieldDraft | null>(null);
  const [newType, setNewType] = useState<string | null>(null);
  const [copying, setCopying] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Where the collection would go, waiting for a yes (spec 032); '' is on its own. */
  const [placing, setPlacing] = useState<{ type: string; app: string } | null>(null);
  const writes = canPropose(space.role);
  const type = types.find((t) => t.id === chosen) ?? types[0];
  const waiting = Object.values(pending).flat().length;
  const waitsPlace = placing !== null && placing.type === type?.id;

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
            values: { appId },
          },
        ],
      },
      m.toast_collection_placed({ name: type.name }),
    );
    setPlacing(null);
    if (change?.state !== 'applied') return;
    if (appId)
      await navigate({
        to: '/s/$space/app/$app/structure',
        params: { space: space.id, app: appId },
        search: { t: type.id },
      });
    else
      await navigate({
        to: '/s/$space/c/$type/structure',
        params: { space: space.id, type: type.id },
      });
  }

  /** A collection like this one, without its entries (spec 037); it opens at once. */
  async function copy(event: React.FormEvent) {
    event.preventDefault();
    const name = copying?.trim();
    if (!type || !name) return;
    const change = await submit(
      { ops: [{ op: 'type.copy', type: type.id, name }] },
      m.toast_type_created({ name }),
    );
    if (!change) return;
    setCopying(null);
    const id = change.effects?.find((e) => e.kind === 'type.created')?.id;
    if (!id) return;
    if (holder.app) setChosen(id);
    else
      await navigate({
        to: '/s/$space/c/$type/structure',
        params: { space: space.id, type: id },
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
    const change = await submit({ ops }, m.toast_structure_applied({ count: waiting }));
    setBusy(false);
    if (change) setPending({});
  }

  function addField() {
    if (!type || !draft || !draftReady(draft)) return;
    const taken = new Set(nextOf(type, pending[type.id] ?? []).fields.map((f) => f.key));
    add(type.id, { op: 'add', field: buildField(draft, keyFrom(draft.label, taken)) });
    setDraft(null);
  }

  const impact = types.flatMap((t) =>
    (pending[t.id] ?? []).map((p) => {
      const n = count(t.id);
      if (p.op === 'add')
        return (isComputed(p.field) ? m.impact_add_computed : m.impact_add)({
          label: p.field.label,
          count: n,
          type: t.name,
        });
      const field = t.fields.find((f) => f.key === p.key);
      // Made required: how many entries have nothing there yet; they stay as they are.
      if (p.op === 'edit' && field && isRequired(p.field) && !isRequired(field))
        return m.impact_required({ label: p.field.label, count: n - filled(t.id, p.key) });
      if (p.op === 'edit')
        return field && field.label !== p.field.label
          ? m.impact_rename({ from: field.label, to: p.field.label, count: n })
          : m.impact_edit({ label: p.field.label, count: n });
      return m.impact_remove({ label: field?.label ?? p.key, count: filled(t.id, p.key) });
    }),
  );

  const next = type ? nextOf(type, pending[type.id] ?? []) : null;
  const rows = type
    ? [
        ...type.fields.map((f) => ({
          field: f,
          renamed: (pending[type.id] ?? []).some((p) => p.op === 'edit' && p.key === f.key),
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
        <div className="apt">
          <HolderMark holder={holder} big />
          <div>
            <h1>{holder.name}</h1>
            <p className="apt-s">{m.structure()}</p>
          </div>
        </div>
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
                  setCopying(null);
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
                value={waitsPlace ? placing.app : (type.appId ?? '')}
                onChange={(e) =>
                  setPlacing(
                    e.target.value === (type.appId ?? '')
                      ? null
                      : { type: type.id, app: e.target.value },
                  )
                }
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
          {writes && type ? (
            <button
              className="btn sm ghost"
              type="button"
              onClick={() => setCopying(m.type_copy_name({ name: type.name }).slice(0, 60))}
            >
              <Icon name="i-copy" />
              {m.type_copy()}
            </button>
          ) : null}
          {canApply(space.role) && holder.app ? (
            <button className="btn sm ghost" type="button" onClick={() => setNewType('')}>
              <Icon name="i-plus" />
              {m.type_one()}
            </button>
          ) : null}
        </div>
        {type && waitsPlace ? (
          <div className="place-ask" role="status">
            <span>
              {placing.app
                ? m.collection_place_ask({
                    name: type.name,
                    app: structure.apps.find((a) => a.id === placing.app)?.name ?? '',
                  })
                : m.collection_out_ask({ name: type.name })}
            </span>
            <button
              className="btn sm pri"
              type="button"
              onClick={() => void place(type, placing.app || null)}
            >
              {m.entry_move_submit()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => setPlacing(null)}>
              {m.cancel()}
            </button>
          </div>
        ) : null}
        {type && copying !== null ? (
          <form className="place-ask" onSubmit={copy}>
            <span>{m.type_copy_ask({ name: type.name })}</span>
            <input
              className="finp"
              autoFocus
              required
              maxLength={60}
              aria-label={m.type_name()}
              value={copying}
              onChange={(e) => setCopying(e.target.value)}
            />
            <button className="btn sm pri" type="submit">
              {canApply(space.role) ? m.type_copy() : m.propose_submit()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => setCopying(null)}>
              {m.cancel()}
            </button>
          </form>
        ) : null}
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
                <About key={type.id} type={type} count={count(type.id)} writes={writes} />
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
                                    : m.pend_changed()}
                              </span>
                            ) : null}
                          </b>
                          <span className="dim">{KIND_NAME[field.kind]()}</span>
                          <span className="hm muted">
                            {setting(
                              next?.fields.find((f) => f.key === field.key) ?? field,
                              structure,
                              next?.fields ?? type.fields,
                            )}
                          </span>
                          {writes && !added && !removed ? (
                            <button
                              className="iconbtn"
                              type="button"
                              aria-label={m.field_options_of({ label })}
                              aria-expanded={menu === field.key}
                              onClick={() => {
                                setMenu(menu === field.key ? null : field.key);
                                setChanging(
                                  draftOf(next?.fields.find((f) => f.key === field.key) ?? field),
                                );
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
                              value={changing.label}
                              aria-label={m.field_new_name()}
                              onChange={(e) => setChanging({ ...changing, label: e.target.value })}
                            />
                            <FieldSettings
                              draft={changing}
                              structure={structure}
                              fields={(next?.fields ?? type.fields).filter(
                                (f) => f.key !== field.key,
                              )}
                              self={type.id}
                              existing
                              onChange={(patch) => setChanging({ ...changing, ...patch })}
                            />
                            <button
                              className="btn sm"
                              type="button"
                              disabled={(() => {
                                const now = next?.fields.find((f) => f.key === field.key) ?? field;
                                return (
                                  !draftReady({ ...changing, kind: field.kind, target: 'kept' }) ||
                                  JSON.stringify(changedField(now, changing)) ===
                                    JSON.stringify(now)
                                );
                              })()}
                              onClick={() => {
                                add(type.id, {
                                  op: 'edit',
                                  key: field.key,
                                  field: changedField(field, changing),
                                });
                                setMenu(null);
                              }}
                            >
                              {m.field_change()}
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
                          <KindSelect
                            draft={draft}
                            computed
                            onChange={(patch) => setDraft({ ...draft, ...patch })}
                          />
                          <button
                            className="btn sm"
                            type="button"
                            disabled={!draftReady(draft)}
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
                        <div className="fmenu">
                          <FieldSettings
                            draft={draft}
                            structure={structure}
                            fields={next?.fields ?? type.fields}
                            self={type.id}
                            onChange={(patch) => setDraft({ ...draft, ...patch })}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="fr2">
                        <span />
                        <button
                          className="btn sm ghost"
                          style={{ justifySelf: 'start' }}
                          type="button"
                          onClick={() => setDraft(EMPTY_DRAFT)}
                        >
                          <Icon name="i-plus" />
                          {m.field_one()}
                        </button>
                      </div>
                    )
                  ) : null}
                </div>
                <Templates key={`t:${type.id}`} type={type} />
              </>
            ) : (
              <div className="empty">{m.app_no_types()}</div>
            )}
            {holder.app ? <TopicCare key={holder.app.id} app={holder.app} types={types} /> : null}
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
