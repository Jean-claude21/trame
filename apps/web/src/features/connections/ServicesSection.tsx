import { useEffect, useState, type ReactNode } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { DriveStatus } from '@/shared/data/shapes.ts';
import { CalendarSection, type CalendarStatus } from '@/features/calendar/index.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { DriveSection } from '@/features/files/index.ts';
import { MessengerSection, type MessengerStatus } from './MessengerSection.tsx';
import { IdeasOffer } from '@/features/routines/index.ts';
import { Folding } from '@/shared/ui/Folding.tsx';
import { fold } from '@/shared/words/fold.ts';
import { aboutTool, AccountRow, OfferedRow, ToolRow, useSheet } from './ToolRows.tsx';
import { toolName, useTools } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';

interface Service {
  id: string;
  /** What the search reads. */
  words: string;
  on: boolean;
  /** In trouble: it stays in sight when its block is folded. */
  broken?: boolean;
  row: ReactNode;
}

/** More connected services than this start folded: what follows them is then in sight. */
const MANY = 4;

const Rows = ({ of }: Readonly<{ of: Service[] }>) =>
  of.length ? (
    <div className="blk">
      {of.map((s) => (
        <div key={s.id} className="srv-row">
          {s.row}
        </div>
      ))}
    </div>
  ) : null;

/** One place's state: undefined while it is read, null when it could not be. */
function useStatus<T>(path: string, version: number) {
  const [status, setStatus] = useState<T | null>();
  useEffect(() => {
    let here = true;
    call<T>('GET', path).then(
      (s) => here && setStatus(s),
      () => here && setStatus(null),
    );
    return () => {
      here = false;
    };
  }, [path, version]);
  return [status, setStatus] as const;
}

/**
 * Every service in one list (spec 082): what is connected, then what can be, seen at once. The same in
 * the settings and beside the conversation; `back` is where a sign-in elsewhere returns.
 */
export function ServicesList({
  back = () => `${location.pathname}?tab=services`,
  onAdd,
}: Readonly<{ back?: () => string; onAdd: () => void }>) {
  const { revision } = useConsole();
  const tools = useTools(revision);
  const [messenger, setMessenger] = useStatus<MessengerStatus>('/v1/messenger', revision);
  const [drive, setDrive] = useStatus<DriveStatus>('/v1/me/drive', revision);
  const [calendar, setCalendar] = useStatus<CalendarStatus>('/v1/me/calendar', revision);
  const [query, setQuery] = useState('');

  if (!tools || messenger === undefined || drive === undefined || calendar === undefined)
    return (
      <div className="srv" aria-busy="true">
        <div className="blk srv-wait">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} />
          ))}
        </div>
      </div>
    );

  // Those of one account wait together until they are open: one sign-in for all (spec 084).
  const accountOf = (preset: string | null) => tools.offered.find((o) => o.id === preset)?.account;
  const alone = tools.tools.filter((t) => t.state !== 'sign_in' || !accountOf(t.preset));
  const had = new Set(alone.map((t) => t.preset));
  const left = tools.available ? tools.offered.filter((o) => !had.has(o.id)) : [];
  const accounts = [...new Set(left.flatMap((o) => (o.account ? [o.account] : [])))];
  const all: Service[] = [
    ...(drive
      ? [
          {
            id: 'drive',
            words: `${BRANDS.drive!.name} ${m.drive_lead()}`,
            on: drive.connected,
            row: (
              <DriveSection
                drive={drive}
                onGone={() => setDrive({ ...drive, connected: false, email: '' })}
              />
            ),
          },
        ]
      : []),
    ...(calendar
      ? [
          {
            id: 'calendar',
            words: `${m.calendar_brand()} ${m.calendar_lead()}`,
            on: calendar.state === 'connected' || calendar.state === 'broken',
            broken: calendar.state === 'broken',
            row: <CalendarSection status={calendar} setStatus={setCalendar} />,
          },
        ]
      : []),
    ...(messenger
      ? [
          {
            id: 'messenger',
            words: `${BRANDS.messenger!.name} ${m.messenger_lead()}`,
            on: messenger.linked,
            row: <MessengerSection status={messenger} setStatus={setMessenger} />,
          },
        ]
      : []),
    ...alone.map((t) => ({
      id: t.id,
      words: `${toolName(t)} ${aboutTool(t.preset)} ${t.address}`,
      on: t.state !== 'sign_in',
      broken: t.state === 'broken',
      row: <ToolRow tool={t} account={accountOf(t.preset)} back={back} />,
    })),
    ...accounts.map((account) => {
      const offers = left.filter((o) => o.account === account);
      return {
        id: `account:${account}`,
        words: `${account} ${offers.map((o) => `${o.name} ${aboutTool(o.id)}`).join(' ')}`,
        on: false,
        row: <AccountRow account={account} offers={offers} back={back} />,
      };
    }),
    ...left
      .filter((o) => !o.account)
      .map((o) => ({
        id: o.id,
        words: `${o.name} ${aboutTool(o.id)}`,
        on: false,
        row: <OfferedRow offer={o} back={back} />,
      })),
  ];
  const wanted = fold(query).split(/\s+/).filter(Boolean);
  const found = all.filter((s) => wanted.every((w) => fold(s.words).includes(w)));
  const groups = [
    { key: 'on', name: m.services_on(), rows: found.filter((s) => s.on) },
    { key: 'off', name: m.services_off(), rows: found.filter((s) => !s.on) },
  ].filter((g) => g.rows.length);

  return (
    <div className="srv">
      <div className="srv-top">
        <label className="srv-find">
          <Icon name="i-search" />
          <input
            type="search"
            value={query}
            maxLength={80}
            placeholder={m.services_find()}
            aria-label={m.services_find()}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {tools.available ? (
          <button className="btn" type="button" onClick={onAdd}>
            <Icon name="i-plus" />
            {m.services_add()}
          </button>
        ) : null}
      </div>
      {tools.tools.some((t) => t.state === 'connected') ? <IdeasOffer /> : null}
      {groups.map((g) => (
        <Folding
          key={g.key}
          name={`services.${g.key}`}
          title={g.name}
          count={g.rows.length}
          folded={g.key === 'on' && g.rows.length > MANY}
          open={wanted.length > 0}
          always={<Rows of={g.rows.filter((s) => s.broken)} />}
        >
          <Rows of={g.rows} />
        </Folding>
      ))}
      {groups.length ? null : (
        <p className="muted srv-none" role="status">
          {m.services_none({ q: query.trim() })}
        </p>
      )}
      <p className="muted fnote">{tools.available ? m.tools_lead() : m.tools_unavailable()}</p>
    </div>
  );
}

/** Settings › Services. */
export function ServicesSection() {
  const open = useSheet();
  return <ServicesList onAdd={() => open('tool')} />;
}
