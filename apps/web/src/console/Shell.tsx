import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, type Space } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { LangSwitch } from '@/shell/Entry.tsx';
import { useTalk } from './talk.ts';
import { TalkView } from './TalkView.tsx';
import { Palette } from './Palette.tsx';
import { CallButton, Plus } from './Plus.tsx';
import { Waiting } from './Outbox.tsx';
import { appColor } from './format.ts';
import { InviteModal } from './Invite.tsx';
import { ROLE_NAME } from './roles.ts';
import { outbox } from './outbox.ts';
import { allHolders, HolderLink, HolderMark } from './holders.tsx';
import { postJson } from '@/account/viewer.ts';
import { silenceHere } from './push.ts';
import { getLocale } from '@/paraglide/runtime.js';
import { SharedLink } from '@/shares/SharedLink.tsx';
import * as m from '@/paraglide/messages.js';

/** The colour dot of an app (mockup `dot`). */
export function Dot({ hue }: Readonly<{ hue: number }>) {
  return <span className="dotc" style={{ background: appColor(hue) }} />;
}

/** A page head (mockup `ph`). */
export function PageHead({
  title,
  sub,
  children,
}: Readonly<{ title: ReactNode; sub?: string; children?: ReactNode }>) {
  return (
    <div className="ph">
      <h1>{title}</h1>
      {sub ? <span className="sub">{sub}</span> : null}
      <div className="sp" />
      {children}
    </div>
  );
}

const initial = (text: string) => (text.trim()[0] ?? '?').toUpperCase();

function SpaceRows({
  spaces,
  current,
  className,
  onPick,
  onNew,
}: Readonly<{
  spaces: Space[];
  current: string;
  className: string;
  onPick: (id: string) => void;
  onNew: () => void;
}>) {
  return (
    <>
      {spaces.map((sp) => (
        <button
          key={sp.id}
          type="button"
          className={`${className}${sp.id === current ? ' on' : ''}`}
          onClick={() => onPick(sp.id)}
        >
          <span className="spdot">{initial(sp.name)}</span>
          <span style={{ flex: 1, textAlign: 'left' }}>
            {sp.name}
            {sp.kind === 'personal' ? <small className="muted"> {m.space_private()}</small> : null}
          </span>
          {sp.id === current ? <Icon name="i-check" /> : null}
        </button>
      ))}
      <button type="button" className={className} onClick={onNew}>
        <Icon name="i-plus" />
        <span style={{ flex: 1, textAlign: 'left' }}>{m.space_new()}</span>
      </button>
    </>
  );
}

function NewSpace({ onClose }: Readonly<{ onClose: () => void }>) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      const space = await call<Space>('POST', '/v1/spaces', { name });
      onClose();
      // The space is its own once people are in it: it opens on inviting them.
      await navigate({ href: `/s/${space.id}?invite=1` });
    } catch (e) {
      setError(failure(e));
    }
  }
  return (
    <>
      <div className="scrim on" onClick={onClose} />
      <form
        className="modal on form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ns-title"
        onSubmit={create}
      >
        <h3 id="ns-title">{m.space_new()}</h3>
        <p className="muted">{m.space_new_lead()}</p>
        <label className="field">
          <span>{m.space_name()}</span>
          <input
            className="finp"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            autoFocus
          />
        </label>
        {error ? (
          <p className="err" role="alert">
            {error}
          </p>
        ) : null}
        <div className="acts">
          <button className="btn pri" type="submit">
            {m.space_create()}
          </button>
          <button className="btn ghost" type="button" onClick={onClose}>
            {m.cancel()}
          </button>
        </div>
      </form>
    </>
  );
}

export function setTheme() {
  const now = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.cookie = `trame_theme=${now}; path=/; max-age=34560000; samesite=lax`;
  document.documentElement.dataset.theme = now;
}

/** The mockup's window: side bar, top bar, the panel and the sheet beside it, the phone bar. */
export function Shell({ children, sheet }: Readonly<{ children: ReactNode; sheet: ReactNode }>) {
  const { viewer, spaces, space, structure, shared } = useConsole();
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [switcher, setSwitcher] = useState(false);
  const [menu, setMenu] = useState(false);
  const [newSpace, setNewSpace] = useState(false);
  const [palette, setPalette] = useState(false);
  const [mac, setMac] = useState(false);
  const base = `/s/${space.id}`;

  const talk = useTalk();
  const { open: talking, setOpen: setTalking } = talk;
  const onTalk = path === `${base}/talk`;
  // « Appeler » from the phone's home screen: Trame opens on the call (spec 061).
  const { voice, startCall } = talk;
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('call') !== '1' || !voice) return;
    url.searchParams.delete('call');
    window.history.replaceState(window.history.state, '', url);
    setTalking(true);
    void startCall();
  }, [voice, startCall, setTalking]);
  // « Inviter », in the bar of a shared space, and right after the space is made (spec 077).
  const invites = space.kind === 'shared' && space.role === 'owner';
  const [inviting, setInviting] = useState<'fresh' | 'more' | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('invite') !== '1') return;
    url.searchParams.delete('invite');
    window.history.replaceState(window.history.state, '', url);
    if (invites) setInviting('fresh');
  }, [space.id, invites]);
  // What another app shared, to be filed by Trame (spec 075): put in the conversation, sent by the person.
  const { give, write } = talk;
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('shared') !== '1' || talk.available === undefined) return;
    url.searchParams.delete('shared');
    window.history.replaceState(window.history.state, '', url);
    void (async () => {
      const box = await outbox();
      const shared = await box.share();
      if (!shared) return;
      setTalking(true);
      if (shared.files.length) give(shared.files);
      write([m.share_ask_words(), shared.text].filter(Boolean).join('\n\n'));
      await box.dropShare();
    })().catch(() => undefined);
  }, [talk.available, give, write, setTalking]);
  // The page to write on without a network, and what other apps share, need this worker.
  useEffect(() => {
    void navigator.serviceWorker?.register('/sw.js').catch(() => undefined);
  }, []);
  // Opened and seen: the mark left on the icon by a notification goes.
  useEffect(() => {
    const seen = () => {
      if (document.visibilityState === 'visible')
        void navigator.clearAppBadge?.().catch(() => undefined);
    };
    seen();
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, []);
  // Ctrl J opens and closes the conversation from anywhere (spec 049).
  useEffect(() => {
    const toggle = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j' && !onTalk) {
        e.preventDefault();
        setTalking(!talking);
      }
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, [talking, setTalking, onTalk]);

  // Ctrl K, or ⌘ K on a Mac, opens and closes the palette from anywhere in the console.
  useEffect(() => {
    setMac(/mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent));
    const open = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMenu(false);
        setPalette((on) => !on);
      }
    };
    // A page's own « Noter » button (the welcome steps) opens it too.
    const asked = () => setPalette(true);
    window.addEventListener('keydown', open);
    window.addEventListener('trame:palette', asked);
    return () => {
      window.removeEventListener('keydown', open);
      window.removeEventListener('trame:palette', asked);
    };
  }, []);
  const top = path === base || path === `${base}/` || path === `${base}/apps`;

  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu]);

  const pick = (id: string) => {
    setSwitcher(false);
    setMenu(false);
    void navigate({ to: '/s/$space', params: { space: id } });
  };
  const openNew = () => {
    setSwitcher(false);
    setMenu(false);
    setNewSpace(true);
  };
  async function signOut() {
    await silenceHere();
    await postJson('/auth/sign-out').catch(() => null);
    window.location.href = '/';
  }
  const on = (to: string) => (path === to || path === `${to}/` ? ' on' : '');
  const holders = allHolders(structure);
  const help = `/${getLocale()}/help`;

  return (
    <>
      <div className="win">
        <aside className="side" aria-label={m.nav_label()}>
          <div className="side-head">
            <Link className="mark" to="/" aria-label={m.brand_home()}>
              <svg aria-hidden="true">
                <use href="#m-trame" />
              </svg>
            </Link>
            Trame
          </div>
          <div className="side-scroll">
            <div>
              <button
                className="spsw"
                type="button"
                aria-expanded={switcher}
                onClick={() => setSwitcher(!switcher)}
              >
                <span className="spdot">{initial(space.name)}</span>
                <span className="spn">{space.name}</span>
                <Icon name="i-down" />
              </button>
              {switcher ? (
                <div className="spl">
                  <SpaceRows
                    spaces={spaces}
                    current={space.id}
                    className="ni"
                    onPick={pick}
                    onNew={openNew}
                  />
                </div>
              ) : null}
              {invites ? (
                <button className="ni inv-open" type="button" onClick={() => setInviting('more')}>
                  <Icon name="i-users" />
                  <span>{m.invite_open()}</span>
                </button>
              ) : null}
            </div>
            <nav className="nav">
              <Link className={`ni${on(base)}`} to="/s/$space" params={{ space: space.id }}>
                <Icon name="i-sun" />
                <span>{m.nav_home()}</span>
              </Link>
              <Link
                className={`ni${on(`${base}/agenda`)}`}
                to="/s/$space/agenda"
                params={{ space: space.id }}
              >
                <Icon name="i-cal" />
                <span>{m.nav_agenda()}</span>
              </Link>
              <Link
                className={`ni${on(`${base}/all`)}`}
                to="/s/$space/all"
                params={{ space: space.id }}
              >
                <Icon name="i-layers" />
                <span>{m.nav_views()}</span>
              </Link>
              <Link
                className={`ni${on(`${base}/map`)}`}
                to="/s/$space/map"
                params={{ space: space.id }}
              >
                <Icon name="i-merge" />
                <span>{m.nav_map()}</span>
              </Link>
              <Link
                className={`ni${on(`${base}/files`)}`}
                to="/s/$space/files"
                params={{ space: space.id }}
              >
                <Icon name="i-file" />
                <span>{m.nav_files()}</span>
              </Link>
              <Link
                className={`ni${on(`${base}/skills`)}`}
                to="/s/$space/skills"
                params={{ space: space.id }}
              >
                <Icon name="i-book" />
                <span>{m.nav_skills()}</span>
              </Link>
            </nav>
            <div className="side-sec">
              <span>{m.nav_apps()}</span>
              {space.role === 'edit' || space.role === 'owner' ? (
                <Link
                  to="/s/$space/new-app"
                  params={{ space: space.id }}
                  aria-label={m.app_new()}
                  title={m.app_new()}
                >
                  <Icon name="i-plus" />
                </Link>
              ) : null}
            </div>
            <nav className="nav">
              {holders.length ? (
                holders.map((holder) => (
                  <HolderLink
                    key={holder.id}
                    className={`ni${on(`${base}/${holder.app ? 'app' : 'c'}/${holder.id}`)}`}
                    space={space.id}
                    holder={holder}
                  >
                    <HolderMark holder={holder} />
                    <span>{holder.name}</span>
                    {holder.id === space.captureTypeId ? (
                      <span className="cnt" title={m.capture_here()}>
                        {m.capture_short()}
                      </span>
                    ) : null}
                  </HolderLink>
                ))
              ) : (
                <p className="side-hint">{m.nav_no_apps()}</p>
              )}
            </nav>
            {shared.length ? (
              <>
                <div className="side-sec">
                  <span>{m.shared_with_you()}</span>
                </div>
                <nav className="nav" aria-label={m.shared_with_you()}>
                  {shared.map((s) => (
                    <SharedLink
                      key={s.id}
                      shared={s}
                      className={`ni${on(`${base}/shared/${s.id}`)}`}
                    />
                  ))}
                </nav>
              </>
            ) : null}
          </div>
          <nav className="nav">
            <Link
              className={`ni${on(`${base}/history`)}`}
              to="/s/$space/history"
              params={{ space: space.id }}
            >
              <Icon name="i-hist" />
              <span>{m.nav_history()}</span>
            </Link>
            <Link
              className={`ni${on(`${base}/settings`)}`}
              to="/s/$space/settings"
              params={{ space: space.id }}
            >
              <Icon name="i-gear" />
              <span>{m.nav_settings()}</span>
            </Link>
            <a className="ni" href={help}>
              <Icon name="i-quote" />
              <span>{m.nav_help()}</span>
            </a>
            {viewer.role === 'admin' ? (
              <Link className="ni" to="/admin">
                <Icon name="i-users" />
                <span>{m.nav_admin()}</span>
              </Link>
            ) : null}
          </nav>
          <div className="side-foot">
            <span className="live" />
            <span>
              <b>{space.name}</b> · {ROLE_NAME[space.role]()}
            </span>
          </div>
        </aside>
        <div className="frame">
          <header className="top">
            {top ? (
              <Link className="mark mhome" to="/" aria-label={m.brand_home()}>
                <svg aria-hidden="true">
                  <use href="#m-trame" />
                </svg>
              </Link>
            ) : (
              <button
                className="iconbtn mback"
                type="button"
                aria-label={m.back()}
                title={m.back()}
                onClick={() => window.history.back()}
              >
                <Icon name="i-back" />
              </button>
            )}
            <button className="cap" type="button" onClick={() => setPalette(true)}>
              <Icon name="i-search" />
              <span>{m.palette_cap()}</span>
              <kbd>{mac ? m.palette_key_mac() : m.palette_key()}</kbd>
            </button>
            <div className="sp" />
            <Waiting />
            <CallButton />
            {onTalk ? null : (
              <button
                className={`askb${talking ? ' on' : ''}`}
                type="button"
                aria-expanded={talking}
                aria-label={m.talk_title()}
                title={`${m.talk_title()} (${m.talk_key()})`}
                onClick={() => setTalking(!talking)}
              >
                <svg aria-hidden="true">
                  <use href="#m-trame" />
                </svg>
                <span>{m.talk_open()}</span>
              </button>
            )}
            <button
              className="avatar"
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu}
              aria-label={m.account_menu()}
              title={m.account_menu()}
              onClick={() => setMenu(!menu)}
            >
              {initial(viewer.name ?? viewer.email)}
            </button>
          </header>
          <div className="cards">
            <main className="panel" id="view" tabIndex={-1}>
              {children}
            </main>
            {sheet}
            {talking && !onTalk ? (
              <aside className="talkbox" aria-label={m.talk_title()}>
                <TalkView />
              </aside>
            ) : null}
          </div>
        </div>
      </div>
      <div className={`menu${menu ? ' on' : ''}`} role="menu">
        <div className="mrow">
          <span className="avatar" style={{ width: 26, height: 26 }}>
            {initial(viewer.name ?? viewer.email)}
          </span>
          <span>
            <b style={{ fontWeight: 600 }}>{viewer.name ?? viewer.email}</b>
            {viewer.name ? (
              <>
                <br />
                <small className="muted">{viewer.email}</small>
              </>
            ) : null}
          </span>
        </div>
        <hr />
        <div className="mrow">
          <Icon name="i-globe" />
          <span style={{ flex: 1 }}>{m.lang_label()}</span>
          <LangSwitch signedIn />
        </div>
        {invites ? (
          <button
            className="mrow inv-phone"
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false);
              setInviting('more');
            }}
          >
            <Icon name="i-users" />
            {m.invite_into({ space: space.name })}
          </button>
        ) : null}
        <Link
          className="mrow"
          role="menuitem"
          to="/s/$space/settings"
          params={{ space: space.id }}
          search={{ tab: 'account' }}
          hash="apps"
          onClick={() => setMenu(false)}
        >
          <Icon name="i-phone" />
          {m.apps_title()}
        </Link>
        <button className="mrow" type="button" role="menuitem" onClick={setTheme}>
          <Icon name="i-moon" />
          {m.theme_toggle()}
        </button>
        <hr />
        <div className="mlabel">{m.nav_spaces()}</div>
        <SpaceRows
          spaces={spaces}
          current={space.id}
          className="mrow spr"
          onPick={pick}
          onNew={openNew}
        />
        <hr />
        {/* The phone has no side bar: these are here for it. */}
        <Link
          className="mrow m-only"
          role="menuitem"
          to="/s/$space/history"
          params={{ space: space.id }}
          onClick={() => setMenu(false)}
        >
          <Icon name="i-hist" />
          {m.nav_history()}
        </Link>
        <a className="mrow m-only" role="menuitem" href={help}>
          <Icon name="i-quote" />
          {m.nav_help()}
        </a>
        {viewer.role === 'admin' ? (
          <Link className="mrow m-only" role="menuitem" to="/admin">
            <Icon name="i-users" />
            {m.nav_admin()}
          </Link>
        ) : null}
        <button className="mrow" type="button" role="menuitem" onClick={signOut}>
          <Icon name="i-back" />
          {m.sign_out()}
        </button>
      </div>
      {menu ? <div className="menu-catch" onClick={() => setMenu(false)} /> : null}
      <nav className="bnav" aria-label={m.nav_label()}>
        <Link className={on(base).trim()} to="/s/$space" params={{ space: space.id }}>
          <Icon name="i-sun" />
          <span>{m.nav_home()}</span>
        </Link>
        <Link
          className={on(`${base}/agenda`).trim()}
          to="/s/$space/agenda"
          params={{ space: space.id }}
        >
          <Icon name="i-cal" />
          <span>{m.nav_agenda()}</span>
        </Link>
        <Plus key={space.id} />
        <Link
          className={on(`${base}/apps`).trim()}
          to="/s/$space/apps"
          params={{ space: space.id }}
        >
          <Icon name="i-apps" />
          <span>{m.nav_collections_short()}</span>
        </Link>
        <Link
          className={on(`${base}/settings`).trim()}
          to="/s/$space/settings"
          params={{ space: space.id }}
        >
          <Icon name="i-gear" />
          <span>{m.nav_settings()}</span>
        </Link>
      </nav>
      {palette ? <Palette onClose={() => setPalette(false)} /> : null}
      {inviting ? (
        <InviteModal fresh={inviting === 'fresh'} onClose={() => setInviting(null)} />
      ) : null}
      {newSpace ? <NewSpace onClose={() => setNewSpace(false)} /> : null}
    </>
  );
}
