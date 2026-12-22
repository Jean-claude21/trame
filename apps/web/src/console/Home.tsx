import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, canApply, canPropose, type Change, type Entry, type View } from './api.ts';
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
import { Plugged } from './Plugged.tsx';
import { ActorAvatar } from './ActorAvatar.tsx';
import { holderOfType, holderOfView, HolderLink } from './holders.tsx';
import { datedEntries, linkedIn, toCheck, viewEntries } from './views.ts';
import { formatWhen } from './format.ts';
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
  plugged,
}: Readonly<{
  proposed: Change[];
  entries: Entry[];
  today: number;
  plugged: Parameters<typeof Plugged>[0];
}>) {
  const { viewer, space, structure, files, refresh, toast } = useConsole();
  const pinned = structure.views.filter((v) => v.pinned);
  // What waits in the collection that receives quick notes, to be sorted (spec 021).
  const capture = typeById(structure, space.captureTypeId);
  const notes = capture ? entries.filter((e) => e.typeId === capture.id) : [];
  const soon = comingUp(entries, structure);
  // What an AI or a program read or deduced, not yet seen by a person (spec 039).
  const checks = toCheck(entries, structure);
  const [allChecks, setAllChecks] = useState(false);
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
      toast(failure(error), { refused: true });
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
            : checks.length
              ? m.home_checks({ count: checks.length })
              : m.home_nothing_waiting()}
        </p>
        <Plugged {...plugged} />

        <div className="sec-h">
          <h3>{decides ? m.home_decide() : m.home_proposals()}</h3>
          <span className="n">{waiting + checks.length}</span>
        </div>
        <section className="blk">
          {proposed.map((change) => (
            <div className="dc" key={change.id}>
              <ActorAvatar change={change} />
              <div className="body">
                <b>
                  {whoOf(change, viewer)} · {summaryOf(change, structure, files)}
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
          {checks.slice(0, allChecks ? undefined : 5).map(({ entry, fields }) => (
            <div className="dc" key={entry.id}>
              <span className="av">
                <Icon name="i-eye" />
              </span>
              <div className="body">
                <b>{titleOf(entry)}</b>
                <small>
                  {typeById(structure, entry.typeId)?.name} ·{' '}
                  {m.home_check({ fields: fields.map((f) => f.label).join(', ') })}
                </small>
              </div>
              <div className="acts">
                <Link
                  className="btn sm"
                  to="."
                  search={(prev: Record<string, unknown>) => ({ ...prev, e: entry.id })}
                >
                  {m.home_check_open()}
                </Link>
              </div>
            </div>
          ))}
          {!allChecks && checks.length > 5 ? (
            <button className="btn sm ghost more" type="button" onClick={() => setAllChecks(true)}>
              {m.home_check_more({ count: checks.length - 5 })}
            </button>
          ) : null}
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
          {!waiting && !notes.length && !checks.length ? (
            <div className="empty">{m.home_all_filed()}</div>
          ) : null}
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

        {pinned.map((view) => (
          <Pinned key={view.id} view={view} entries={entries} />
        ))}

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

/**
 * A view pinned to the home page (spec 023): its first entries, soonest first when dated; a box
 * left unticked is ticked from here in one Change.
 */
function Pinned({ view, entries }: Readonly<{ view: View; entries: Entry[] }>) {
  const { viewer, space, structure, submit } = useConsole();
  const holder = holderOfView(structure, view, m.space_all());
  if (!holder) return null;
  const kept = viewEntries(
    entries,
    holder.types,
    view.filter,
    view.tables,
    linkedIn(structure, entries, {}, viewer.id),
  );
  const dated = datedEntries(kept, holder.types);
  const order = [
    ...dated.map((d) => d.entry),
    ...kept.filter((e) => !dated.some((d) => d.entry.id === e.id)),
  ];
  const whenOf = (entry: Entry) => dated.find((d) => d.entry.id === entry.id)?.date;
  const box = (entry: Entry) =>
    typeById(structure, entry.typeId)?.fields.find(
      (f) => f.kind === 'checkbox' && entry.values[f.key] !== true,
    );
  return (
    <>
      <div className="sec-h">
        <h3>{view.name}</h3>
        <HolderLink className="n" space={space.id} holder={holder} search={{ v: view.id }}>
          {m.home_pinned_all({ count: kept.length })}
        </HolderLink>
      </div>
      <section className="blk">
        {order.slice(0, 6).map((entry) => {
          const tick = canPropose(space.role) ? box(entry) : undefined;
          const when = whenOf(entry);
          return (
            <div className="it" key={entry.id}>
              {tick ? (
                <input
                  type="checkbox"
                  className="fcheck"
                  aria-label={m.home_tick({ field: tick.label, title: titleOf(entry) })}
                  onChange={() =>
                    void submit(
                      {
                        ops: [
                          { op: 'entry.update', entry: entry.id, values: { [tick.key]: true } },
                        ],
                      },
                      m.home_ticked({ title: titleOf(entry) }),
                    )
                  }
                />
              ) : null}
              <HolderLink
                className="body"
                space={space.id}
                holder={holderOfType(structure, typeById(structure, entry.typeId)!)}
                search={{ e: entry.id }}
              >
                <b>{titleOf(entry)}</b>
                <small>
                  {typeById(structure, entry.typeId)?.name}
                  {when ? ` · ${formatWhen(when)}` : ''}
                </small>
              </HolderLink>
            </div>
          );
        })}
        {kept.length ? null : <div className="empty">{m.home_pinned_empty()}</div>}
      </section>
    </>
  );
}
