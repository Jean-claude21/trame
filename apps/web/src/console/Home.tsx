import { CreditNearEnd } from './ServicesUsed.tsx';
import { spanText, useDay } from './day.ts';
import { Today } from './DayView.tsx';
import { AskAim, Aims } from './AimsView.tsx';
import { HomeChecks, HomeDeck } from './HomeDeck.tsx';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { OnDevice } from './OnDevice.tsx';
import { canApply, type Change, type Entry, type View } from './api.ts';
import { useConsole } from './context.tsx';
import { daysUntil, formatDateShown, formatDay, titleOf, typeById } from './format.ts';
import { FirstSteps } from './FirstSteps.tsx';
import { HeldCases, type Held } from './RuleCard.tsx';
import { WorkCard, type Work } from './WorkCard.tsx';
import { Ideas, type Idea } from './Ideas.tsx';
import { ReadingTold } from './ReadingTold.tsx';
import { useWelcome, Welcome } from './Welcome.tsx';
import { Decisions } from './Decisions.tsx';
import type { Same } from './follows.ts';
import type { ToolCall } from './tools.ts';
import { CallCard } from './Calling.tsx';
import { RemindHere } from './RemindHere.tsx';
import { Plugged } from './Plugged.tsx';
import { holderOfType, holderOfView, HolderLink } from './holders.tsx';
import { toCheck } from './views.ts';
import { useViewEntries, ViewBlock } from './ViewBlock.tsx';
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
  sames,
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
  /** What came from a tool and may be already here (spec 130). */
  sames: Same[];
  proposed: Change[];
  entries: Entry[];
  today: number;
  plugged: Parameters<typeof Plugged>[0];
}>) {
  const { viewer, space, structure } = useConsole();
  const pinned = structure.views.filter((v) => v.pinned);
  // What waits in the collection that receives quick notes, to be sorted (spec 021).
  const capture = typeById(structure, space.captureTypeId);
  const notes = capture ? entries.filter((e) => e.typeId === capture.id) : [];
  const soon = comingUp(entries, structure);
  // What an AI or a program read or deduced, not yet seen by a person (spec 039).
  const checks = toCheck(entries, structure);
  const hour = new Date().getHours();
  const hello = hour < 5 || hour >= 18 ? m.home_evening() : m.home_morning();
  const waiting = proposed.length + calls.length + sames.length;
  const mine = ideas.filter((i) => i.spaceId === space.id);
  // Who can apply decides; who can only propose sees their suggestions wait.
  const decides = canApply(space.role);
  const first = useWelcome(entries);
  const { day, failed, read } = useDay();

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
            <section className="blk">
              <Decisions proposed={proposed} calls={calls} sames={sames} />
            </section>
          </>
        ) : null}
      </Welcome>
    );

  // Today's are on the thread, or folded under it.
  const ahead = soon.filter((row) => row.days > 0);
  const coming = (
    <section className="soon">
      <div className="sec-h">
        <h3>{m.home_soon()}</h3>
      </div>
      <OnDevice>
        {ahead.length ? (
          <ul>
            {ahead.slice(0, 6).map((row) => (
              <li key={`${row.entry.id}-${row.label}`}>
                <HolderLink
                  space={space.id}
                  holder={holderOfType(structure, typeById(structure, row.entry.typeId)!)}
                  search={{ e: row.entry.id }}
                >
                  <b>{formatDateShown(row.date, 'relative')}</b>
                  <span>
                    {titleOf(row.entry)}
                    <small>{typeById(structure, row.entry.typeId)?.name}</small>
                  </span>
                </HolderLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{m.home_nothing_soon()}</p>
        )}
      </OnDevice>
    </section>
  );

  const rest = (
    <>
      <ReadingTold />
      <CallCard />
      <RemindHere />
      <CreditNearEnd />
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

      <HomeChecks checks={checks} notes={notes} />

      <HomeMail />

      {pinned.map((view) => (
        <Pinned key={view.id} view={view} entries={entries} />
      ))}

      <Plugged {...plugged} />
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
          {day?.events.length ? `${m.home_events({ count: day.events.length })} ` : null}
          {day && day.free !== null ? m.day_free({ span: spanText(day.free) }) : null}
          {waiting ? (
            <a className="ph-only" href="#waiting">
              {decides
                ? m.home_waiting({ count: waiting })
                : m.home_proposals_waiting({ count: waiting })}
            </a>
          ) : null}
        </p>
        <div className="hgrid">
          <div>
            <section aria-label={m.day_tab_today()} aria-busy={!day}>
              {day ? (
                <Today day={day} />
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
            {day ? (
              <section className="haims">
                <div className="sec-h">
                  <h3>{m.home_aims()}</h3>
                </div>
                <Aims day={day} />
              </section>
            ) : null}
          </div>
          <aside>
            <HomeDeck proposed={proposed} calls={calls} sames={sames} />
            {coming}
          </aside>
        </div>
        {rest}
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
