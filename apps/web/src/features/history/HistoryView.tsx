import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, read } from '@/shared/data/api.ts';
import { canApply, type Change } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { formatDay, formatTime, summaryOf, VIA_TEXT, whoOf } from '@/shared/words/format.ts';
import { PageHead } from '@/shared/ui/PageHead.tsx';
import { ActorAvatar } from '@/shared/ui/ActorAvatar.tsx';
import * as m from '@/paraglide/messages.js';

/** Whose Changes (server `ChangeSource`). */
export type Source = 'me' | 'members' | 'ai' | 'routines';
type Filter = 'all' | Source;

/** Changes loaded at a time; « Voir plus » loads the next ones. */
export const HISTORY_PAGE = 50;

/**
 * Who changed what, through what, why; everything applied can be undone (mockup `V.history`).
 * Filtered by the server (spec 011): by who, by app, and paged.
 */
export function HistoryView({
  changes,
  sources,
}: Readonly<{ changes: Change[]; sources: Source[] }>) {
  const { viewer, space, structure, files, refresh, toast } = useConsole();
  const [filter, setFilter] = useState<Filter>('all');
  const [app, setApp] = useState('');
  const [list, setList] = useState(changes);
  const [more, setMore] = useState(changes.length === HISTORY_PAGE);
  const [busy, setBusy] = useState(false);

  const query = (before?: string) =>
    `/v1/spaces/${space.id}/changes?${new URLSearchParams({
      limit: String(HISTORY_PAGE),
      ...(filter !== 'all' ? { who: filter } : {}),
      ...(app ? { app } : {}),
      ...(before ? { before } : {}),
    }).toString()}`;

  // A new filter, or the space's history changed (an undo, a decision): the first page again.
  useEffect(() => {
    if (filter === 'all' && !app) {
      setList(changes);
      setMore(changes.length === HISTORY_PAGE);
      return;
    }
    let live = true;
    void read<{ changes: Change[] }>(query()).then(
      (page) => {
        if (!live) return;
        setList(page.changes);
        setMore(page.changes.length === HISTORY_PAGE);
      },
      (error: unknown) => toast(failure(error), { refused: true }),
    );
    return () => {
      live = false;
    };
  }, [changes, filter, app, space.id]);

  async function loadMore() {
    const last = list.at(-1);
    if (!last) return;
    setBusy(true);
    try {
      const page = await read<{ changes: Change[] }>(query(last.createdAt));
      setList((now) => [...now, ...page.changes]);
      setMore(page.changes.length === HISTORY_PAGE);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }

  async function undo(change: Change) {
    try {
      const undone = await call<Change>('POST', `/v1/spaces/${space.id}/changes/${change.id}/undo`);
      await refresh();
      toast(m.toast_undone(), { impact: undone.impact ?? [] });
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }

  const filters: [Filter, string][] = [
    ['all', m.filter_all()],
    ['me', m.who_you()],
    ...(space.members > 1 ? ([['members', m.filter_members()]] as [Filter, string][]) : []),
    ['ai', m.filter_ai()],
    ...(sources.includes('routines')
      ? ([['routines', m.filter_routines()]] as [Filter, string][])
      : []),
  ];

  let day = '';
  return (
    <>
      <PageHead title={m.nav_history()} sub={m.history_sub()}>
        {structure.apps.length ? (
          <select
            className="finp sm hsel"
            value={app}
            aria-label={m.history_app()}
            onChange={(e) => setApp(e.target.value)}
          >
            <option value="">{m.history_all_apps()}</option>
            {structure.apps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        ) : null}
        <div className="seg" role="group" aria-label={m.history_filter()}>
          {filters.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={filter === key ? 'on' : ''}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </PageHead>
      <div className="pb" style={{ padding: 0 }}>
        {/* Days and hours are the person's: the server's clock says others. */}
        <OnDevice>
          {list.length ? (
            list.map((change) => {
              const d = formatDay(change.createdAt);
              const heading = d !== day ? <div className="day">{d}</div> : null;
              day = d;
              return (
                <div key={change.id}>
                  {heading}
                  <div
                    className={`jr${change.state === 'undone' || change.state === 'refused' ? ' undone' : ''}`}
                  >
                    <ActorAvatar change={change} />
                    <div>
                      <b>{whoOf(change, viewer)}</b> ·{' '}
                      <span className="dim">{summaryOf(change, structure, files)}</span>
                    </div>
                    <div className="right">
                      <span className="num">{formatTime(change.createdAt)}</span>
                      {change.state === 'proposed' ? (
                        <Link className="btn sm" to="/s/$space" params={{ space: space.id }}>
                          {m.to_decide()}
                        </Link>
                      ) : change.state === 'refused' ? (
                        <span className="chip">{m.state_refused()}</span>
                      ) : change.state === 'undone' ? (
                        <span className="chip">{m.state_undone()}</span>
                      ) : canApply(space.role) ? (
                        <button className="btn sm ghost" type="button" onClick={() => undo(change)}>
                          <Icon name="i-undo" />
                          {m.undo()}
                        </button>
                      ) : null}
                    </div>
                    <p>
                      {VIA_TEXT[change.via]()}
                      {change.access && change.actor
                        ? ` · ${m.history_for({ who: change.actor })}`
                        : ''}
                      {change.said ? ` · « ${change.said} »` : ''}
                    </p>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="empty">
              {filter === 'all' && !app ? m.history_none() : m.history_empty()}
            </div>
          )}
        </OnDevice>
        {more ? (
          <div className="hmore">
            <button className="btn sm" type="button" disabled={busy} onClick={loadMore}>
              {m.history_more()}
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
