import { useState } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { canApply, type ViewFilter, type ViewKind } from './api.ts';
import { useConsole } from './context.tsx';
import { KIND_NAME } from './AppView.tsx';
import { SheetHead, useClose } from './EntrySheet.tsx';
import { viewKindsFor } from './views.ts';
import { holderById, holderOfView, spaceHolder, viewScope } from './holders.tsx';
import * as m from '@/paraglide/messages.js';

const WHEN: NonNullable<ViewFilter['when']>[] = ['today', 'week', 'future', 'past'];
const WHEN_NAME: Record<NonNullable<ViewFilter['when']>, () => string> = {
  today: m.view_when_today,
  week: m.view_when_week,
  future: m.view_when_future,
  past: m.view_when_past,
};

/**
 * A new view of the current app, collection or whole space, or a saved one to rename, change or
 * remove (mockup `view:` sheet). Only the layouts the fields allow are offered; a view keeps what
 * its filter says and may be pinned to the home page (spec 023). Every gesture is a Change.
 */
export function ViewSheet({ viewId }: Readonly<{ viewId: string | null }>) {
  const { space, structure, submit } = useConsole();
  const close = useClose();
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { app?: string; type?: string };
  const view = viewId ? structure.views.find((v) => v.id === viewId) : undefined;
  // The view's app, collection or space; else the screen's, and the whole space elsewhere.
  const holder = view
    ? holderOfView(structure, view, m.space_all())
    : params.app || params.type
      ? holderById(structure, params.app ?? params.type)
      : spaceHolder(structure, m.space_all());
  const kinds = viewKindsFor(holder?.types ?? []);
  const [name, setName] = useState(view?.name ?? '');
  const [kind, setKind] = useState<ViewKind>(view?.kind ?? kinds[0] ?? 'table');
  const [filter, setFilter] = useState<ViewFilter>(view?.filter ?? {});
  const [pinned, setPinned] = useState(view?.pinned ?? false);
  const boxes = (holder?.types ?? []).some((t) => t.fields.some((f) => f.kind === 'checkbox'));
  const dates = (holder?.types ?? []).some((t) => t.fields.some((f) => f.kind === 'date'));
  const [busy, setBusy] = useState(false);
  if (!holder || (viewId && !view)) return <aside className="sheet" />;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const change = view
      ? await submit(
          { ops: [{ op: 'view.update', view: view.id, values: { name, kind, filter, pinned } }] },
          m.toast_view_saved(),
        )
      : await submit(
          {
            ops: [
              {
                op: 'view.create',
                view: { ...viewScope(holder!), name, kind, filter, pinned },
              },
            ],
          },
          m.toast_view_created({ name }),
        );
    setBusy(false);
    if (!change) return;
    const id = view?.id ?? change.effects.find((e) => e.kind === 'view.created')?.id;
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, add: undefined, v: id }),
    });
  }

  async function remove() {
    if (!view) return;
    const change = await submit(
      { ops: [{ op: 'view.delete', view: view.id }] },
      m.toast_view_deleted(),
    );
    if (change)
      void navigate({
        to: '.',
        search: (prev: Record<string, unknown>) => ({ ...prev, add: undefined, v: undefined }),
      });
  }

  const title = view ? m.view_edit({ name: view.name }) : m.view_new();
  return (
    <aside className="sheet on" aria-label={title}>
      <SheetHead title={title} />
      <div className="sh-b">
        <form className="form" onSubmit={save}>
          <label className="field">
            <span>{m.view_name()}</span>
            <input
              className="finp"
              required
              maxLength={60}
              value={name}
              placeholder={m.view_name_example()}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{m.view_layout()}</span>
            <select
              className="finp"
              value={kind}
              onChange={(e) => setKind(e.target.value as ViewKind)}
            >
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {KIND_NAME[k]()}
                </option>
              ))}
            </select>
          </label>
          <p className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
            {m.view_layout_hint()}
          </p>
          {holder.types.length > 1 ? (
            <fieldset className="choice">
              <legend>{m.view_keep_types()}</legend>
              <span className="checks">
                {holder.types.map((t) => (
                  <label className="check" key={t.id}>
                    <input
                      type="checkbox"
                      checked={!filter.types?.length || filter.types.includes(t.id)}
                      onChange={(e) => {
                        const all = holder.types.map((x) => x.id);
                        const now = filter.types?.length ? filter.types : all;
                        const next = e.target.checked
                          ? [...now, t.id]
                          : now.filter((id) => id !== t.id);
                        setFilter({
                          ...filter,
                          types: next.length === all.length ? undefined : next,
                        });
                      }}
                    />
                    {t.name}
                  </label>
                ))}
              </span>
            </fieldset>
          ) : null}
          {boxes ? (
            <label className="check" style={{ marginBottom: 10 }}>
              <input
                type="checkbox"
                checked={Boolean(filter.open)}
                onChange={(e) => setFilter({ ...filter, open: e.target.checked || undefined })}
              />
              {m.view_keep_open()}
            </label>
          ) : null}
          <label className="check" style={{ marginBottom: 10 }}>
            <input
              type="checkbox"
              checked={Boolean(filter.unsure)}
              onChange={(e) => setFilter({ ...filter, unsure: e.target.checked || undefined })}
            />
            {m.view_keep_unsure()}
          </label>
          {dates ? (
            <label className="field">
              <span>{m.view_keep_when()}</span>
              <select
                className="finp"
                value={filter.when ?? ''}
                onChange={(e) =>
                  setFilter({
                    ...filter,
                    when: (e.target.value || undefined) as ViewFilter['when'],
                  })
                }
              >
                <option value="">{m.view_when_any()}</option>
                {WHEN.map((w) => (
                  <option key={w} value={w}>
                    {WHEN_NAME[w]()}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="check" style={{ marginBottom: 14 }}>
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            {m.view_pinned()}
          </label>
          <div className="acts">
            <button className="btn pri" type="submit" disabled={busy || !name.trim()}>
              <Icon name={view ? 'i-check' : 'i-plus'} />
              {view ? m.save() : canApply(space.role) ? m.view_create() : m.propose_submit()}
            </button>
            <button className="btn ghost" type="button" onClick={close}>
              {m.close()}
            </button>
          </div>
        </form>
        {view ? (
          <button
            className="btn ghost danger"
            type="button"
            style={{ marginTop: 18 }}
            onClick={remove}
          >
            <Icon name="i-x" />
            {m.view_delete()}
          </button>
        ) : null}
      </div>
    </aside>
  );
}
