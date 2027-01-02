import { useState } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import {
  FIRST_BLOCKS,
  viewKindsFor,
  type Block,
  type ChartSettings,
  type ViewLayout,
} from '@trame/contracts';
import { canApply, type CalendarMode, type ViewFilter } from '@/shared/data/shapes.ts';
import type { ViewKind } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { KIND_NAME } from '@/shared/words/kinds.ts';
import { MODE_NAME, MODES } from '@/features/calendar/index.ts';
import { SheetHead, useClose } from '@/shared/ui/SheetHead.tsx';
import { startTrack, TrackFields, trackPlan, trackReady, type TrackDraft } from './TrackFields.tsx';
import { startTree, TreeFields, treePlan } from './TreeFields.tsx';
import { SpanFields } from './SpanFields.tsx';
import { ChartFields, chartReady, firstChart } from './ChartFields.tsx';
import { holderById, holderOfView, spaceHolder, viewScope } from '@/shared/words/holders.tsx';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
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
const SCOPE_NAME = {
  all: m.view_scope_all,
  one: m.view_scope_one,
  some: m.view_scope_some,
} as const;

const HINT = { feed: m.feed_hint, timeline: m.timeline_hint, tree: m.tree_hint };

export function ViewSheet({
  viewId,
  start,
}: Readonly<{
  viewId: string | null;
  /** `chart:<dashboard id>`: a new chart, put on that dashboard once made (spec 042). */
  start?: string | undefined;
}>) {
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
  const [asked, dashboardId] = (start ?? '').split(':');
  const dashboard = structure.views.find((v) => v.id === dashboardId && v.kind === 'overview');
  const [name, setName] = useState(view?.name ?? '');
  const [kind, setKind] = useState<ViewKind>(
    view?.kind ?? kinds.find((k) => k === asked) ?? kinds[0] ?? 'table',
  );
  const [chart, setChart] = useState<ChartSettings | null>(
    view?.layout.chart ?? firstChart(holder?.types ?? []),
  );
  const [track, setTrack] = useState<TrackDraft | null>(
    holder ? startTrack(holder, structure, view?.layout.track) : null,
  );
  const [tree, setTree] = useState(startTree(holder?.types ?? [], view?.layout.tree));
  const [spans, setSpans] = useState(view?.layout.spans ?? {});
  const [filter, setFilter] = useState<ViewFilter>(view?.filter ?? {});
  const [mode, setMode] = useState<CalendarMode | null>(view?.mode ?? null);
  const [pinned, setPinned] = useState(view?.pinned ?? false);
  // How many collections the view keeps (audit 028): one is a choice, not 12 boxes to untick.
  const kept = view?.filter.types?.length ?? 0;
  const [scope, setScope] = useState<'all' | 'one' | 'some'>(
    kept === 0 ? 'all' : kept === 1 ? 'one' : 'some',
  );
  const boxes = (holder?.types ?? []).some((t) => t.fields.some((f) => f.kind === 'checkbox'));
  const dates = (holder?.types ?? []).some((t) => t.fields.some((f) => f.kind === 'date'));
  const [busy, setBusy] = useState(false);
  if (!holder || (viewId && !view)) return <aside className="sheet" />;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const layout: ViewLayout = kind === 'chart' && chart ? { chart } : {};
    if (kind === 'tracker' && track) {
      const plan = trackPlan(track, structure);
      let made: string | undefined;
      if (plan.ops.length) {
        const first = await submit({ ops: plan.ops }, m.toast_saved());
        // Waiting for a yes, the log does not exist yet: the view comes once it does.
        if (first?.state !== 'applied') return setBusy(false);
        made = first.effects.find((e) => e.kind === 'type.created')?.id;
      }
      layout.track = plan.settings(made);
    }
    if (kind === 'tree') {
      const plan = treePlan(tree, structure);
      if (plan.ops.length) {
        const first = await submit({ ops: plan.ops }, m.toast_saved());
        if (first?.state !== 'applied') return setBusy(false);
      }
      layout.tree = plan.settings;
    }
    if (kind === 'timeline' && Object.keys(spans).length) layout.spans = spans;
    const change = view
      ? await submit(
          {
            ops: [
              {
                op: 'view.update',
                view: view.id,
                values: { name, kind, filter, mode, layout, pinned },
              },
            ],
          },
          m.toast_view_saved(),
        )
      : await submit(
          {
            ops: [
              {
                op: 'view.create',
                view: { ...viewScope(holder!), name, kind, filter, mode, layout, pinned },
              },
            ],
          },
          m.toast_view_created({ name }),
        );
    setBusy(false);
    if (!change) return;
    const id = view?.id ?? change.effects.find((e) => e.kind === 'view.created')?.id;
    if (dashboard && id && change.state === 'applied') {
      const blocks: Block[] = [
        ...(dashboard.layout.blocks ?? FIRST_BLOCKS),
        { view: id, size: 'm' },
      ];
      await submit(
        { ops: [{ op: 'view.update', view: dashboard.id, values: { layout: { blocks } } }] },
        m.dash_saved(),
      );
      close();
      return;
    }
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        add: undefined,
        at: undefined,
        v: id,
      }),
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
          {kind === 'chart' && chart ? (
            <ChartFields
              chart={chart}
              types={holder.types}
              structure={structure}
              onChange={setChart}
            />
          ) : null}
          {kind === 'tracker' && track ? (
            <TrackFields draft={track} holder={holder} structure={structure} onChange={setTrack} />
          ) : null}
          {kind === 'timeline' || kind === 'feed' || kind === 'tree' ? (
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
              {HINT[kind]()}
            </p>
          ) : null}
          {kind === 'tree' ? (
            <TreeFields draft={tree} types={holder.types} onChange={setTree} />
          ) : null}
          {kind === 'timeline' ? (
            <SpanFields types={holder.types} spans={spans} onChange={setSpans} />
          ) : null}
          {kind === 'overview' ? (
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
              {m.view_dashboard_hint()}
            </p>
          ) : null}
          {kind === 'calendar' ? (
            <label className="field">
              <span>{m.view_opens()}</span>
              <select
                className="finp"
                value={mode ?? ''}
                onChange={(e) => setMode((e.target.value || null) as CalendarMode | null)}
              >
                <option value="">{m.view_opens_last()}</option>
                {MODES.map((k) => (
                  <option key={k} value={k}>
                    {MODE_NAME[k]()}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {holder.types.length > 1 ? (
            <fieldset className="choice">
              <legend>{m.view_keep_types()}</legend>
              <div className="seg scope-seg" role="group" aria-label={m.view_keep_types()}>
                {(['all', 'one', 'some'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={scope === k ? 'on' : ''}
                    aria-pressed={scope === k}
                    onClick={() => {
                      setScope(k);
                      const first = filter.types?.[0] ?? holder.types[0]!.id;
                      setFilter({
                        ...filter,
                        types: k === 'all' ? undefined : k === 'one' ? [first] : filter.types,
                      });
                    }}
                  >
                    {SCOPE_NAME[k]()}
                  </button>
                ))}
              </div>
              {scope === 'one' ? (
                <select
                  className="finp"
                  aria-label={m.view_scope_pick()}
                  value={filter.types?.[0] ?? ''}
                  onChange={(e) => setFilter({ ...filter, types: [e.target.value] })}
                >
                  <TypeOptions structure={structure} types={holder.types} />
                </select>
              ) : null}
              {scope === 'some' ? (
                <span className="checks">
                  {holder.types.map((t) => (
                    <label className="check" key={t.id}>
                      <input
                        type="checkbox"
                        checked={Boolean(filter.types?.includes(t.id))}
                        onChange={(e) => {
                          const now = filter.types ?? [];
                          const next = e.target.checked
                            ? [...now, t.id]
                            : now.filter((id) => id !== t.id);
                          setFilter({ ...filter, types: next.length ? next : undefined });
                        }}
                      />
                      {t.name}
                    </label>
                  ))}
                </span>
              ) : null}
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
            <button
              className="btn pri"
              type="submit"
              disabled={
                busy ||
                !name.trim() ||
                (kind === 'chart' && !chartReady(chart, holder.types)) ||
                (kind === 'tracker' && !(track && trackReady(track, structure)))
              }
            >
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
