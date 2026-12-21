import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, canApply, type Change, type Entry } from './api.ts';
import { failure, useConsole } from './context.tsx';
import {
  daysUntil,
  formatDate,
  formatDay,
  summaryOf,
  titleOf,
  typeById,
  VIA_TEXT,
  whoOf,
} from './format.ts';
import { useWelcome, Welcome } from './Welcome.tsx';
import { ActorAvatar } from './ActorAvatar.tsx';
import { holderOfType, HolderLink } from './holders.tsx';
import * as m from '@/paraglide/messages.js';

/** Deadlines in the next 14 days: date fields marked « échéance » in the space's types. */
function comingUp(entries: Entry[], structure: ReturnType<typeof useConsole>['structure']) {
  const rows: { entry: Entry; label: string; date: string; days: number }[] = [];
  for (const entry of entries) {
    const type = typeById(structure, entry.typeId);
    for (const field of type?.fields ?? []) {
      if (field.kind !== 'date' || !field.deadline) continue;
      const value = entry.values[field.key];
      if (typeof value !== 'string') continue;
      const days = daysUntil(value);
      if (days >= 0 && days <= 14) rows.push({ entry, label: field.label, date: value, days });
    }
  }
  return rows.sort((a, b) => a.days - b.days);
}

export function Home({
  proposed,
  entries,
  today,
}: Readonly<{ proposed: Change[]; entries: Entry[]; today: number }>) {
  const { viewer, space, structure, files, refresh, toast } = useConsole();
  // What waits in the collection that receives quick notes, to be sorted (spec 021).
  const capture = typeById(structure, space.captureTypeId);
  const notes = capture ? entries.filter((e) => e.typeId === capture.id) : [];
  const soon = comingUp(entries, structure);
  const hour = new Date().getHours();
  const hello = hour < 5 || hour >= 18 ? m.home_evening() : m.home_morning();
  const waiting = proposed.length;
  // Who can apply decides; who can only propose sees their suggestions wait.
  const decides = canApply(space.role);
  const first = useWelcome(entries);

  async function decide(change: Change, verb: 'accept' | 'refuse') {
    try {
      await call('POST', `/v1/spaces/${space.id}/changes/${change.id}/${verb}`);
      await refresh();
      toast(verb === 'accept' ? m.toast_accepted() : m.toast_refused());
    } catch (error) {
      toast(failure(error));
    }
  }

  if (first) return <Welcome notes={notes} />;

  return (
    <div className="pb">
      <div className="home">
        <h2 className="hello" suppressHydrationWarning>
          {viewer.name ? `${hello}, ${viewer.name}` : hello}
        </h2>
        {space.kind === 'shared' ? (
          <p className="spacetag">
            <Icon name="i-users" />
            {m.home_space_shared({ space: space.name, count: space.members })}
          </p>
        ) : null}
        <p className="lede" suppressHydrationWarning>
          {formatDay(new Date().toISOString())}.{' '}
          {waiting
            ? decides
              ? m.home_waiting({ count: waiting })
              : m.home_proposals_waiting({ count: waiting })
            : m.home_nothing_waiting()}
        </p>

        <div className="sec-h">
          <h3>{decides ? m.home_decide() : m.home_proposals()}</h3>
          <span className="n">{waiting}</span>
        </div>
        <section className="blk">
          {proposed.map((change) => (
            <div className="dc" key={change.id}>
              <ActorAvatar change={change} />
              <div className="body">
                <b>
                  {whoOf(change, viewer.email)} · {summaryOf(change, structure, files)}
                </b>
                <small>
                  {VIA_TEXT[change.via]()}
                  {change.said ? ` · « ${change.said} »` : ''}
                </small>
              </div>
              <div className="acts">
                {decides ? (
                  <>
                    <button
                      className="btn sm pri"
                      type="button"
                      onClick={() => decide(change, 'accept')}
                    >
                      {m.accept()}
                    </button>
                    <button
                      className="btn sm ghost"
                      type="button"
                      onClick={() => decide(change, 'refuse')}
                    >
                      {m.refuse()}
                    </button>
                  </>
                ) : (
                  <span className="chip">{m.waiting_owner()}</span>
                )}
              </div>
            </div>
          ))}
          {notes.length ? (
            <div className="dc">
              <span className="av">
                <Icon name="i-inbox" />
              </span>
              <div className="body">
                <b>{m.home_capture({ count: notes.length, name: capture!.name })}</b>
                <small>
                  {notes
                    .slice(0, 2)
                    .map((n) => `« ${titleOf(n)} »`)
                    .join(', ')}
                </small>
              </div>
              <div className="acts">
                <HolderLink
                  className="btn sm"
                  space={space.id}
                  holder={holderOfType(structure, capture!)}
                >
                  {m.see()}
                </HolderLink>
              </div>
            </div>
          ) : null}
          {!waiting && !notes.length ? <div className="empty">{m.home_all_filed()}</div> : null}
        </section>

        <div className="sec-h">
          <h3>{m.home_soon()}</h3>
          <span className="n">{m.home_14_days()}</span>
        </div>
        <section className="blk">
          {soon.length ? (
            soon.map((row) => {
              const type = typeById(structure, row.entry.typeId);
              return (
                <HolderLink
                  key={`${row.entry.id}-${row.label}`}
                  className="it click"
                  space={space.id}
                  holder={holderOfType(structure, type!)}
                  search={{ e: row.entry.id }}
                >
                  <span className="t warnc num">{formatDate(row.date).slice(0, 5)}</span>
                  <span className="lead-ic warnc">
                    <Icon name="i-bell" />
                  </span>
                  <span className="body">
                    <b className="warnc">{titleOf(row.entry)}</b>
                    <small>
                      {row.label} · {type?.name} ·{' '}
                      {row.days === 0 ? m.today() : m.in_days({ count: row.days })}
                    </small>
                  </span>
                  <span className="end">
                    <Icon name="i-chev" />
                  </span>
                </HolderLink>
              );
            })
          ) : (
            <div className="empty">{m.home_nothing_soon()}</div>
          )}
        </section>

        <p className="foot-line">
          {today ? m.home_changes_today({ count: today }) : m.home_no_changes()}{' '}
          <Link to="/s/$space/history" params={{ space: space.id }}>
            {m.home_see_history()}
          </Link>
        </p>
      </div>
    </div>
  );
}
