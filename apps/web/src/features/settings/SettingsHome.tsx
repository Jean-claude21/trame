import { useEffect, useState, type ReactNode } from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import { assistantLogo, BRANDS, Icon, Mascot, type IconName } from '@trame/design';
import { LangSwitch } from '@/account/Entry.tsx';
import type { Access, MessengerStatus } from '@/features/connections/index.ts';
import { call } from '@/shared/data/api.ts';
import type { DriveStatus } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { minutesText } from '@/features/talk/index.ts';
import type { CalendarStatus } from '@/features/calendar/index.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Face, Faces, myPhoto } from '@/shared/ui/Face.tsx';
import { formatDate } from '@/shared/words/format.ts';
import type { OwnAi } from './OwnAiForm.tsx';
import { usePlan } from '@/shared/data/plan.ts';
import { Ring } from '@/shared/ui/Ring.tsx';
import { routineSentence } from '@/shared/words/routines.ts';
import { isRule } from '@/features/routines/index.ts';
import {
  groupName,
  groupOf,
  SETTINGS_FOUND,
  SETTINGS_GROUPS,
  SETTINGS_TABS,
  type SettingsGroup,
  type SettingsTab,
} from './settingsTabs.ts';
import { fold } from '@/shared/words/fold.ts';
import { secondsLeft, useTalk } from '@/shared/data/talk.ts';
import { isOver, useSources } from '@/shared/data/sources.ts';
import { toolLogo, toolName, useTools } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';

const SHOWN = 4;
const LINES = 3;

/** The overview of the settings (spec 123): six questions, each with its answer of now. */
export function SettingsHome({
  accesses,
  routines,
}: Readonly<{ accesses: Access[]; routines: Routine[] }>) {
  const [query, setQuery] = useState('');
  const linked = useLinked(accesses);
  const wrong = linked?.filter((l) => l.broken).map((l) => l.name) ?? [];
  return (
    <>
      <div className="ph set-ph">
        <div>
          <h1>{m.nav_settings()}</h1>
          <p className="sub" role="status">
            {wrong.length
              ? m.settings_wrong({ names: wrong.join(', ') })
              : linked
                ? m.settings_fine()
                : ' '}
          </p>
        </div>
        <div className="sp" />
        <label className="set-find">
          <Icon name="i-search" />
          <input
            type="search"
            value={query}
            maxLength={60}
            placeholder={m.settings_find()}
            aria-label={m.settings_find()}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="pb set-home">
        {query.trim() ? (
          <Found query={query} />
        ) : (
          <div className="sets">
            <Links linked={linked} />
            <Alone routines={routines} />
            <MyAi />
            <You />
            <Space />
            <Plan />
          </div>
        )}
      </div>
    </>
  );
}

function To({
  tab,
  className,
  label,
  children,
}: Readonly<{ tab: SettingsTab; className?: string; label?: string; children: ReactNode }>) {
  const { space } = useConsole();
  return (
    <Link
      to="/s/$space/settings"
      params={{ space: space.id }}
      search={{ tab }}
      className={className}
      aria-label={label}
      title={label}
    >
      {children}
    </Link>
  );
}

function Tile({
  group,
  says,
  children,
}: Readonly<{ group: SettingsGroup; says: string; children: ReactNode }>) {
  const { space } = useConsole();
  return (
    <section className="set">
      <h2>
        <To tab={SETTINGS_GROUPS[group][0]}>
          {groupName(group, space.name)}
          <Icon name="i-chev" />
        </To>
      </h2>
      <div className="set-in">{children}</div>
      <p>{says}</p>
    </section>
  );
}

interface Linked {
  key: string;
  name: string;
  icon: IconName;
  broken: boolean;
}
/** Everything connected, by this person: their services, then the AIs that may come here. */
function useLinked(accesses: Access[]): Linked[] | null {
  const { revision } = useConsole();
  const tools = useTools(revision);
  const sources = useSources();
  const [own, setOwn] = useState<Linked[] | null>(null);
  useEffect(() => {
    let here = true;
    const ask = <T,>(path: string) => call<T>('GET', path).catch(() => null);
    void Promise.all([
      ask<DriveStatus>('/v1/me/drive'),
      ask<CalendarStatus>('/v1/me/calendar'),
      ask<MessengerStatus>('/v1/messenger'),
    ]).then(([drive, calendar, messenger]) => {
      if (!here) return;
      const broken = calendar?.state === 'broken';
      const has: [string, boolean, boolean][] = [
        ['calendar', calendar?.state === 'connected' || broken, broken],
        ['drive', Boolean(drive?.connected), false],
        ['messenger', Boolean(messenger?.linked), false],
      ];
      setOwn(
        has.flatMap(([id, on, off]) => (on ? [{ key: id, ...BRANDS[id]!, broken: off }] : [])),
      );
    });
    return () => {
      here = false;
    };
  }, [revision]);
  if (!tools || !own || !sources) return null;
  const all: Linked[] = [
    ...sources
      .filter((s) => s.opened.length)
      .map((s) => ({
        key: s.id,
        name: s.name,
        icon: BRANDS[s.id]?.icon ?? ('i-plug' as const),
        broken: isOver(s),
      })),
    ...tools.tools
      .filter((t) => t.state !== 'sign_in')
      .map((t) => ({
        key: t.id,
        name: toolName(t),
        icon: toolLogo(t.preset, t.address),
        broken: t.state === 'broken',
      })),
    ...own,
    ...accesses
      .filter((a) => a.kind === 'assistant')
      .map((a) => ({ key: a.id, name: a.name, icon: assistantLogo(a.name), broken: false })),
  ];
  // What needs a hand is named first, then what has a page of its own: the rest may be counted.
  return [...all.filter((l) => l.broken), ...all.filter((l) => !l.broken)];
}

function Links({ linked }: Readonly<{ linked: Linked[] | null }>) {
  const names = linked?.map((l) => l.name) ?? [];
  const more = names.length - SHOWN;
  return (
    <Tile
      group="links"
      says={
        !linked
          ? ''
          : !names.length
            ? m.settings_links_none()
            : more > 0
              ? m.settings_links_more({ names: names.slice(0, SHOWN).join(', '), count: more })
              : m.settings_links_on({ names: names.join(', ') })
      }
    >
      <span className="set-logos">
        {(linked ?? []).slice(0, SHOWN).map((l) => (
          <span key={l.key} className={l.broken ? 'bad' : ''} title={l.name}>
            <Icon name={l.icon} />
          </span>
        ))}
        <To tab="services" label={m.settings_link_add()}>
          <Icon name="i-plus" />
        </To>
      </span>
    </Tile>
  );
}

/** One's own routines, each with its switch; those that need a trial first are on their page. */
function Alone({ routines }: Readonly<{ routines: Routine[] }>) {
  const { viewer, space, structure, submit } = useConsole();
  const router = useRouter();
  const mine = routines.filter((r) => r.accountId === viewer.id && !isRule(r));
  const more = routines.length - Math.min(mine.length, LINES);
  return (
    <Tile
      group="auto"
      says={
        !routines.length
          ? m.settings_auto_none()
          : more > 0
            ? m.settings_auto_more({ count: more })
            : m.settings_auto_says()
      }
    >
      {mine.length ? (
        <ul className="set-autos">
          {mine.slice(0, LINES).map((r) => {
            const what = routineSentence(r, structure);
            return (
              <li key={r.id}>
                <span title={what}>{what}</span>
                <button
                  className={`sw${r.paused ? ' off' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={!r.paused}
                  aria-label={m.routine_pause_label({ what })}
                  disabled={space.role === 'read'}
                  onClick={async () => {
                    const done = await submit(
                      {
                        ops: [
                          { op: 'routine.update', routine: r.id, values: { paused: !r.paused } },
                        ],
                      },
                      r.paused ? m.toast_routine_resumed() : m.toast_routine_paused(),
                    );
                    if (done) await router.invalidate();
                  }}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <To tab="routines" className="btn white">
          <Icon name="i-plus" />
          {m.routine_new()}
        </To>
      )}
    </Tile>
  );
}

function MyAi() {
  const { viewer } = useConsole();
  const [about, setAbout] = useState<OwnAi | null>(null);
  useEffect(() => {
    let here = true;
    call<OwnAi>('GET', '/v1/me/ai').then(
      (a) => here && setAbout(a),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, []);
  const mine = about?.mine;
  return (
    <Tile
      group="ai"
      says={
        mine
          ? mine.broken
            ? m.settings_ai_broken({ name: mine.name })
            : m.settings_ai_mine({ name: mine.name })
          : about && !about.trame
            ? m.settings_ai_choose()
            : m.settings_ai_trame()
      }
    >
      <span className="set-pal">
        <Mascot kind={viewer.mascot} mood="listen" />
      </span>
    </Tile>
  );
}

function You() {
  const { viewer } = useConsole();
  const name = viewer.name ?? viewer.email;
  return (
    <Tile group="you" says={m.settings_you_says()}>
      <Face className="face big" name={name} src={myPhoto(viewer.photo)} />
      <span className="set-who">
        <b>{name}</b>
        <LangSwitch signedIn />
      </span>
    </Tile>
  );
}

function Space() {
  const { viewer, space, structure } = useConsole();
  const shared = space.kind === 'shared';
  const others = structure.people.filter((p) => p.id !== viewer.id).map((p) => p.name);
  return (
    <Tile
      group="space"
      says={
        !shared
          ? m.space_personal_explained()
          : others.length
            ? m.settings_space_with({ names: others.slice(0, SHOWN).join(', ') })
            : m.settings_space_alone()
      }
    >
      {structure.people.length ? (
        <Faces space={space.id} people={structure.people} />
      ) : (
        <Face className="face big" name={viewer.name ?? viewer.email} src={myPhoto(viewer.photo)} />
      )}
      {shared && space.role === 'owner' ? (
        <To tab="space" className="btn white">
          {m.settings_invite_short()}
        </To>
      ) : null}
    </Tile>
  );
}

/** What is left, in minutes of call when they are counted, else in the day's written AI. */
function Plan() {
  const { mine } = usePlan();
  const talk = useTalk();
  const left = secondsLeft(talk.calls);
  const day = Math.max(0, Math.round((1 - talk.used) * 100));
  const minutes = left === null ? null : Math.ceil(left / 60);
  return (
    <Tile
      group="plan"
      says={
        minutes === null
          ? m.settings_plan_day()
          : `${minutesText(talk.calls)}. ${m.settings_plan_data()}`
      }
    >
      <Ring
        share={left === null ? day / 100 : talk.calls.allowed ? left / talk.calls.allowed : 0}
        label={minutes === null ? m.settings_day_left({ n: day }) : minutesText(talk.calls)}
      >
        <span className="set-left">
          <b>{minutes ?? `${day} %`}</b>
          <small>{minutes === null ? m.settings_of_day() : m.settings_minutes_unit()}</small>
        </span>
      </Ring>
      {mine?.on ? (
        <span className="set-who">
          <b>{mine.plan === 'plus' ? m.plan_plus() : m.plan_free()}</b>
          {mine.plan === 'plus' && mine.until ? (
            <small>{m.settings_until({ day: formatDate(mine.until.slice(0, 10)) })}</small>
          ) : null}
        </span>
      ) : null}
    </Tile>
  );
}

function Found({ query }: Readonly<{ query: string }>) {
  const { space } = useConsole();
  const wanted = fold(query).split(/\s+/).filter(Boolean);
  const found = SETTINGS_TABS.flatMap((tab) =>
    SETTINGS_FOUND[tab]
      .map((name) => ({ tab, name: name(), group: groupName(groupOf(tab), space.name) }))
      .filter((f) => wanted.every((w) => fold(`${f.name} ${f.group}`).includes(w))),
  );
  if (!found.length) return <p className="muted">{m.settings_find_none({ q: query.trim() })}</p>;
  return (
    <ul className="set-found">
      {found.map((f) => (
        <li key={`${f.tab}-${f.name}`}>
          <To tab={f.tab}>
            <span>
              <b>{f.name}</b>
              <small>{f.group}</small>
            </span>
            <Icon name="i-chev" />
          </To>
        </li>
      ))}
    </ul>
  );
}
