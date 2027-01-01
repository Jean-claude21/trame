import { CreditNearEnd } from './ServicesUsed.tsx';
import { useDay } from './day.ts';
import { Today } from './DayView.tsx';
import { AskAim, Aims } from './AimsView.tsx';
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { OnDevice } from './OnDevice.tsx';
import { call, canApply, type Change, type Entry, type View } from './api.ts';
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
import { FirstSteps } from './FirstSteps.tsx';
import { HeldCases, type Held } from './RuleCard.tsx';
import { WorkCard, type Work } from './WorkCard.tsx';
import { Ideas, type Idea } from './Ideas.tsx';
import { ReadingTold } from './ReadingTold.tsx';
import { useWelcome, Welcome } from './Welcome.tsx';
import { WaitingCall } from './ToolSheet.tsx';
import type { ToolCall } from './tools.ts';
import { CallCard } from './Calling.tsx';
import { RemindHere } from './RemindHere.tsx';
import { Plugged } from './Plugged.tsx';
import { ActorAvatar } from './ActorAvatar.tsx';
import { holderOfType, holderOfView, HolderLink } from './holders.tsx';
import { toCheck } from './views.ts';
import { useViewEntries, ViewBlock } from './ViewBlock.tsx';
import { ServicesAsked } from './ServiceWork.tsx';
import { HomeMail } from '@/mail/index.ts';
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
  calls,
  ideas,
  works,
  held,
}: Readonly<{
  ideas: Idea[];
  /** What is being done in steps, or stopped short today (spec 103). */
  works: Work[];
  held: Held[];
  /** What a connected tool would do, waiting for the person's word (spec 048). */
  calls: ToolCall[];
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
  const waiting = proposed.length + calls.length;
  const mine = ideas.filter((i) => i.spaceId === space.id);
  // Who can apply decides; who can only propose sees their suggestions wait.
  const decides = canApply(space.role);
  const first = useWelcome(entries);
  const { day, failed, read } = useDay();
  const [tab, setTab] = useState<'today' | 'aims'>('today');

  async function decide(change: Change, verb: 'accept' | 'refuse') {
    try {
      const decided = await call<Change>(
        'POST',
        `/v1/spaces/${space.id}/changes/${change.id}/${verb}`,
      );
      await refresh();
      toast(verb === 'accept' ? m.toast_accepted() : m.toast_refused(), {
        impact: decided.impact ?? [],
      });
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }

  const decisions = (
    <>
      {calls.map((c) => (
        <WaitingCall key={c.id} waiting={c} onDecided={() => void refresh()} />
      ))}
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
            <ServicesAsked change={change} />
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
    </>
  );

  if (first)
    return (
      <Welcome notes={notes} reminder={plugged.routines.length > 0}>
        <ReadingTold />
        <AskAim first />
        {waiting ? (
          <>
            <div className="sec-h">
              <h3>{decides ? m.home_decide() : m.home_proposals()}</h3>
              <span className="n">{waiting}</span>
            </div>
            <section className="blk">{decisions}</section>
          </>
        ) : null}
      </Welcome>
    );

  const rest = (
    <>
      <ReadingTold />
      <CallCard />
      <RemindHere />
      <CreditNearEnd />
      <Plugged {...plugged} />
      <FirstSteps
        kept={entries.length > 0}
        reminder={plugged.routines.length > 0}
        assistant={plugged.accesses.some((a) => a.kind === 'assistant')}
      />

      {[...new Set(held.map((h) => h.routineId))].map((id) => {
        const rule = plugged.routines.find((r) => r.id === id);
        return rule && 'name' in rule.what ? (
          <HeldCases
            key={id}
            routine={id}
            name={rule.what.name}
            held={held.filter((h) => h.routineId === id)}
          />
        ) : null;
      })}

      {works.length ? (
        <>
          <div className="sec-h">
            <h3>{m.home_works()}</h3>
            <span className="n">{works.length}</span>
          </div>
          <div className="workcs">
            {works.map((w) => (
              <WorkCard key={w.id} id={w.id} first={w} />
            ))}
          </div>
        </>
      ) : null}

      <Ideas ideas={mine} />

      <div className="sec-h" id="waiting">
        <h3>{decides ? m.home_decide() : m.home_proposals()}</h3>
        <span className="n">{waiting + checks.length}</span>
      </div>
      <section className="blk">
        {decisions}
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

      <HomeMail />

      <div className="sec-h">
        <h3>{m.home_soon()}</h3>
        <span className="n">{m.home_14_days()}</span>
      </div>
      <section className="blk">
        <OnDevice>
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
        </OnDevice>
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
    </>
  );

  return (
    <div className="pb">
      <div className="home">
        <h2 className="hello">
          <OnDevice before={'\u00a0'}>{viewer.name ? `${hello}, ${viewer.name}` : hello}</OnDevice>
        </h2>
        {space.kind === 'shared' ? (
          <p className="spacetag">
            <Icon name="i-users" />
            {m.home_space_shared({ space: space.name, count: space.members })}
          </p>
        ) : null}
        <p className="lede">
          <OnDevice>{formatDay(new Date().toISOString())}. </OnDevice>
          {waiting ? (
            <a href="#waiting" onClick={() => setTab('today')}>
              {decides
                ? m.home_waiting({ count: waiting })
                : m.home_proposals_waiting({ count: waiting })}
            </a>
          ) : checks.length ? (
            m.home_checks({ count: checks.length })
          ) : mine.length ? (
            m.home_ideas()
          ) : (
            m.home_nothing_waiting()
          )}
        </p>
        <div className="htabs" role="tablist" aria-label={m.day_tabs()}>
          {(['today', 'aims'] as const).map((id) => (
            <button
              key={id}
              role="tab"
              type="button"
              id={`home-${id}`}
              aria-selected={tab === id}
              aria-controls="home-panel"
              onClick={() => setTab(id)}
            >
              {id === 'today' ? m.day_tab_today() : m.day_tab_aims()}
            </button>
          ))}
        </div>
        <section id="home-panel" role="tabpanel" aria-labelledby={`home-${tab}`} aria-busy={!day}>
          {day ? (
            tab === 'today' ? (
              <Today day={day} />
            ) : (
              <Aims day={day} />
            )
          ) : failed ? (
            <p className="dcalm">
              {m.day_failed()}{' '}
              <button className="lk" type="button" onClick={() => void read()}>
                {m.day_retry()}
              </button>
            </p>
          ) : (
            <div className="dwait" />
          )}
        </section>
        {tab === 'aims' ? null : rest}
      </div>
    </div>
  );
}

/**
 * A view pinned to the home page (spec 023): its chart, or its first entries.
 */
export function Pinned({ view, entries }: Readonly<{ view: View; entries: Entry[] }>) {
  const { space, structure } = useConsole();
  const holder = holderOfView(structure, view, m.space_all());
  const kept = useViewEntries(view, holder, entries);
  if (!holder) return null;
  const names = {
    ...Object.fromEntries(entries.map((e) => [e.id, titleOf(e)])),
    ...Object.fromEntries(structure.people.map((p) => [p.id, p.name])),
  };
  return (
    <>
      <div className="sec-h">
        <h3>{view.name}</h3>
        <HolderLink className="n" space={space.id} holder={holder} search={{ v: view.id }}>
          {m.home_pinned_all({ count: kept.length })}
        </HolderLink>
      </div>
      <section className="blk">
        <ViewBlock
          view={view}
          kept={kept}
          holder={holder}
          names={names}
          entries={entries}
          held={structure.types.map((t) => t.id)}
        />
      </section>
    </>
  );
}
