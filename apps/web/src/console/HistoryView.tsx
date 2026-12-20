import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, canApply, type Change } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { formatDay, formatTime, summaryOf, VIA_TEXT, actorInitial, whoOf } from './format.ts';
import { PageHead } from './Shell.tsx';
import * as m from '@/paraglide/messages.js';

type Filter = 'all' | 'me' | 'others';

/** Who changed what, through what, why; everything applied can be undone (mockup `V.history`). */
export function HistoryView({ changes }: Readonly<{ changes: Change[] }>) {
  const { viewer, space, structure, files, refresh, toast } = useConsole();
  const [filter, setFilter] = useState<Filter>('all');
  const list = changes.filter((c) =>
    filter === 'all'
      ? true
      : filter === 'me'
        ? c.actor === viewer.email && !c.agent
        : c.actor !== viewer.email || c.agent,
  );

  async function undo(change: Change) {
    try {
      await call('POST', `/v1/spaces/${space.id}/changes/${change.id}/undo`);
      await refresh();
      toast(m.toast_undone());
    } catch (error) {
      toast(failure(error));
    }
  }

  let day = '';
  return (
    <>
      <PageHead title={m.nav_history()} sub={m.history_sub()}>
        <div className="seg" role="group" aria-label={m.history_filter()}>
          {(
            [
              ['all', m.filter_all()],
              ['me', m.who_you()],
              ['others', m.filter_others()],
            ] as const
          ).map(([key, label]) => (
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
                  <span className="av">{actorInitial(change)}</span>
                  <div>
                    <b>{whoOf(change, viewer.email)}</b> ·{' '}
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
                    {change.agent ? ` · ${m.history_for({ who: change.actor })}` : ''}
                    {change.said ? ` · « ${change.said} »` : ''}
                  </p>
                </div>
              </div>
            );
          })
        ) : (
          <div className="empty">{m.history_empty()}</div>
        )}
      </div>
    </>
  );
}
