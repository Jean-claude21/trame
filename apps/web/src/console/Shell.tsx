import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { useConsole } from './context.tsx';
import { LangSwitch } from '@/shell/Entry.tsx';
import { useTalk } from './talk.ts';
import { TalkView } from './TalkView.tsx';
import { Palette } from './Palette.tsx';
import { PhoneBar, PhoneTitle } from './Phone.tsx';
import { initial, NewSpace, SpaceRows } from './Spaces.tsx';
import { CallButton, Plus } from './Plus.tsx';
import { BarPages, BarTopics } from './Bar.tsx';
import { FoldButton, FoldedName } from './Fold.tsx';
import { useFolded } from './pins.ts';
import { Dock, DOCK } from './Dock.tsx';
import { EyesFloat } from './Eyes.tsx';
import { Face, Faces, myPhoto } from './Face.tsx';
import { Yes } from './Yes.tsx';
import { Waiting } from './Outbox.tsx';
import { appColor } from './format.ts';
import { InviteModal } from './Invite.tsx';
import { ROLE_NAME } from './roles.ts';
import { outbox } from './outbox.ts';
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
      <div className="ph-t">
        <h1>{title}</h1>
        {sub ? <p className="sub">{sub}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** The person's letter: the account menu, in the bar or on the phone's top line. */
function AccountButton({
  name,
  src,
  open,
  onOpen,
}: Readonly<{ name: string; src: string | null; open: boolean; onOpen: (open: boolean) => void }>) {
  return (
    <button
      className="avatar"
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={m.account_menu()}
      title={m.account_menu()}
      onClick={() => onOpen(!open)}
    >
      <Face name={name} src={src} className="" />
    </button>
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
  const { folded, fold } = useFolded();
  const side = useRef<HTMLElement>(null);

  const talk = useTalk();
  const { open: talking, setOpen: setTalking } = talk;
  const onTalk = path === `${base}/talk`;
  // « Appeler » from the phone's home screen: Trame opens on the call (spec 061).
  const { voice, startCall } = talk;
  useEffect(() => {
    const url = new URL(window.location.href);
    const asked = url.searchParams.get('call');
    if (!asked || !voice) return;
    url.searchParams.delete('call');
    window.history.replaceState(window.history.state, '', url);
    setTalking(true);
    void startCall(asked === 'video');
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

  // Ctrl K, or ⌘ K on a Mac, goes to the field of the page; the palette stands in where there is none.
  const docked = !talking && !onTalk;
  useEffect(() => {
    const write = () => {
      if (docked && matchMedia('(min-width:761px)').matches) window.dispatchEvent(new Event(DOCK));
      else setPalette((on) => !on);
    };
    setMac(/mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent));
    const open = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMenu(false);
        write();
      }
    };
    // A page's own « Noter » button (the welcome steps) opens it too.
    const asked = write;
    window.addEventListener('keydown', open);
    window.addEventListener('trame:palette', asked);
    return () => {
      window.removeEventListener('keydown', open);
      window.removeEventListener('trame:palette', asked);
    };
  }, [docked]);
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
  const help = `/${getLocale()}/help`;

  return (
    <>
      <div className="win">
        <aside
          id="side"
          ref={side}
          className={`side${folded ? ' min' : ''}`}
          aria-label={m.nav_label()}
        >
          <div className="side-head">
            <Link className="mark" to="/" aria-label={m.brand_home()}>
              <svg aria-hidden="true">
                <use href="#m-trame" />
              </svg>
            </Link>
            <span className="side-brand">Trame</span>
            <FoldButton folded={folded} onFold={fold} />
          </div>
          <div className="side-scroll">
            <div>
              <button
                className="spsw"
                type="button"
                aria-expanded={switcher}
                onClick={() => setSwitcher(!switcher)}
              >
                {space.kind === 'shared' && viewer.faces && structure.people.length > 1 ? (
                  <Faces space={space.id} people={structure.people} />
                ) : (
                  <span className="spdot">{initial(space.name)}</span>
                )}
                <span className="spn">{space.name}</span>
                <Icon name="i-down" />
              </button>
              {switcher && folded ? (
                <div className="menu-catch" onClick={() => setSwitcher(false)} />
              ) : null}
              {switcher ? (
                <div className="spl">
                  <SpaceRows
                    spaces={spaces}
                    current={space.id}
                    className="ni"
                    onPick={pick}
                    onNew={openNew}
                  />
                  {invites ? (
                    <button
                      className="ni inv-open"
                      type="button"
                      onClick={() => setInviting('more')}
                    >
                      <Icon name="i-users" />
                      <span>{m.invite_open()}</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <BarPages path={path} />
            <div className="side-sec">
              <span>{m.nav_apps_bar()}</span>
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
            <BarTopics path={path} />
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
          <div className="side-end">
            <Waiting />
            {path.replace(/\/$/, '') === base ? null : <Yes key={space.id} />}
            {viewer.role === 'admin' ? (
              <Link className="ni" to="/admin">
                <Icon name="i-users" />
                <span>{m.nav_admin()}</span>
              </Link>
            ) : null}
            <div className="side-me">
              <Link
                className={`ni${on(`${base}/settings`)}`}
                to="/s/$space/settings"
                params={{ space: space.id }}
              >
                <Icon name="i-gear" />
                <span>{m.nav_settings()}</span>
              </Link>
              <AccountButton
                name={viewer.name ?? viewer.email}
                src={myPhoto(viewer.photo)}
                open={menu}
                onOpen={setMenu}
              />
            </div>
          </div>
        </aside>
        {folded ? <FoldedName bar={side} /> : null}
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
            <PhoneTitle />
            <button
              className="cap"
              type="button"
              aria-label={m.palette_cap()}
              onClick={() => setPalette(true)}
            >
              <Icon name="i-search" />
              <span>{m.palette_cap()}</span>
              <kbd>{mac ? m.palette_key_mac() : m.palette_key()}</kbd>
            </button>
            <div className="sp" />
            {/* A topic has its own « + », which adds to it. */}
            {/\/(app|c)\//.test(path) ? null : <Plus key={space.id} />}
            <Waiting />
            <CallButton />
            <CallButton video />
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
            <AccountButton
              name={viewer.name ?? viewer.email}
              src={myPhoto(viewer.photo)}
              open={menu}
              onOpen={setMenu}
            />
          </header>
          <div className="cards">
            <div className="page">
              <main className="panel" id="view" tabIndex={-1}>
                {children}
              </main>
              {docked ? <Dock path={path} mac={mac} /> : null}
              {docked ? <EyesFloat onBack={() => setTalking(true)} /> : null}
            </div>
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
          <Face name={viewer.name ?? viewer.email} src={myPhoto(viewer.photo)} />
          <span>
            <b style={{ fontWeight: 600 }}>{viewer.name ?? viewer.email}</b>
            {viewer.name ? (
              <>
                <br />
                <small className="muted">{viewer.email}</small>
              </>
            ) : null}
            <br />
            <small className="muted">
              {space.name} · {ROLE_NAME[space.role]()}
            </small>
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
            className="mrow"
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
        {/* The phone has no side bar: what it holds besides the five places. */}
        <Link
          className="mrow m-only"
          role="menuitem"
          to="/s/$space/settings"
          params={{ space: space.id }}
          onClick={() => setMenu(false)}
        >
          <Icon name="i-gear" />
          {m.nav_settings()}
        </Link>
        <Link
          className="mrow m-only"
          role="menuitem"
          to="/s/$space/files"
          params={{ space: space.id }}
          onClick={() => setMenu(false)}
        >
          <Icon name="i-file" />
          {m.nav_files()}
        </Link>
        <Link
          className="mrow m-only"
          role="menuitem"
          to="/s/$space/skills"
          params={{ space: space.id }}
          onClick={() => setMenu(false)}
        >
          <Icon name="i-book" />
          {m.nav_skills()}
        </Link>
        <Link
          className="mrow"
          role="menuitem"
          to="/s/$space/history"
          params={{ space: space.id }}
          onClick={() => setMenu(false)}
        >
          <Icon name="i-hist" />
          {m.nav_history()}
        </Link>
        <a className="mrow" role="menuitem" href={help}>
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
      <PhoneBar />
      {palette ? <Palette onClose={() => setPalette(false)} /> : null}
      {inviting ? (
        <InviteModal fresh={inviting === 'fresh'} onClose={() => setInviting(null)} />
      ) : null}
      {newSpace ? <NewSpace onClose={() => setNewSpace(false)} /> : null}
    </>
  );
}
