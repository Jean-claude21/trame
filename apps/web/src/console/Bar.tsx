import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { createIsomorphicFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon, type IconName } from '@trame/design';
import { useWaitingMail } from '@/mail/index.ts';
import { useConsole } from './context.tsx';
import * as m from '@/paraglide/messages.js';

const FIRST = [
  { key: 'home', to: '/s/$space', icon: 'i-sun', name: m.nav_home },
  { key: 'mail', to: '/s/$space/mail', icon: 'i-mail', name: m.nav_mail },
  { key: 'agenda', to: '/s/$space/agenda', icon: 'i-cal', name: m.nav_agenda },
] as const satisfies readonly { key: string; to: string; icon: IconName; name: () => string }[];
/** Behind « Plus »: each can be pinned in the bar (spec 095). */
const MORE = [
  { key: 'all', to: '/s/$space/all', icon: 'i-layers', name: m.nav_views },
  { key: 'map', to: '/s/$space/map', icon: 'i-merge', name: m.nav_map },
  { key: 'files', to: '/s/$space/files', icon: 'i-file', name: m.nav_files },
  { key: 'skills', to: '/s/$space/skills', icon: 'i-book', name: m.nav_skills },
] as const satisfies readonly { key: string; to: string; icon: IconName; name: () => string }[];

/** Kept in a cookie, so that the page arrives with the bar as the person left it. */
const COOKIE = 'trame_bar';
const cookies = createIsomorphicFn()
  .server(() => getRequestHeader('cookie') ?? '')
  .client(() => document.cookie);
const pinnedNow = () =>
  (new RegExp(`(?:^|;\\s*)${COOKIE}=([a-z.]*)`).exec(cookies())?.[1] ?? '').split('.');

/** The pages of the bar: the few of every day, those one pinned, and the others behind « Plus ». */
export function BarPages({ path }: Readonly<{ path: string }>) {
  const { space, revision } = useConsole();
  const base = `/s/${space.id}`;
  const waiting = useWaitingMail(revision);
  const [pinned, setPinned] = useState<string[]>(pinnedNow);
  const at = (key: string) =>
    path.replace(/\/$/, '') === (key === 'home' ? base : `${base}/${key}`);
  // On a page that is not pinned, the list opens: one always sees where one is.
  const [opened, setOpened] = useState<boolean | null>(null);
  const open = opened ?? MORE.some((p) => at(p.key) && !pinned.includes(p.key));
  function pin(key: string) {
    const next = MORE.map((p) => p.key as string).filter((k) =>
      k === key ? !pinned.includes(k) : pinned.includes(k),
    );
    document.cookie = `${COOKIE}=${next.join('.')}; path=/; max-age=34560000; samesite=lax`;
    setPinned(next);
    setOpened(true);
  }
  const row = (p: (typeof FIRST)[number] | (typeof MORE)[number]) => (
    <Link
      key={p.key}
      className={`ni${at(p.key) ? ' on' : ''}`}
      to={p.to}
      params={{ space: space.id }}
    >
      <Icon name={p.icon} />
      <span>{p.name()}</span>
      {p.key === 'mail' && waiting ? (
        <span className="cnt" title={m.mail_to_answer()}>
          {waiting}
        </span>
      ) : null}
    </Link>
  );
  return (
    <nav className="nav">
      {FIRST.map(row)}
      {MORE.filter((p) => pinned.includes(p.key)).map(row)}
      <button
        className="ni"
        type="button"
        aria-expanded={open}
        aria-controls="bar-more"
        onClick={() => setOpened(!open)}
      >
        <Icon name="i-more" />
        <span>{m.nav_more()}</span>
        <Icon name="i-down" className={`ico turn${open ? ' up' : ''}`} />
      </button>
      {open ? (
        <div className="bar-more" id="bar-more">
          {MORE.map((p) => {
            const on = pinned.includes(p.key);
            const label = on ? m.nav_unpin({ name: p.name() }) : m.nav_pin({ name: p.name() });
            return (
              <div key={p.key} className="pinrow">
                {row(p)}
                <button
                  className={`iconbtn${on ? ' on' : ''}`}
                  type="button"
                  aria-pressed={on}
                  aria-label={label}
                  title={label}
                  onClick={() => pin(p.key)}
                >
                  <Icon name="i-pin" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </nav>
  );
}
