import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from '@tanstack/react-router';
import { BRANDS, Icon, Mascot, MASCOT_KINDS, type MascotKind } from '@trame/design';
import { ApiError, call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { formatDate } from '@/shared/words/format.ts';
import { LangSwitch } from '@/account/Entry.tsx';
import { postJson } from '@/account/viewer.ts';
import { setTheme } from '@/shared/ui/theme.ts';
import * as m from '@/paraglide/messages.js';
import { useSheet } from '@/features/connections/index.ts';
import { TakeOver } from './TakeOver.tsx';
import { PhotoRow } from './PhotoRow.tsx';
import { Devices } from '@/shared/ui/Devices.tsx';
import { Applications } from './Applications.tsx';
import { silenceHere, useDevices } from '@/shared/data/push.ts';

/**
 * The account's rows (mockup `account`): name, language, theme, export, sign out, deletion after
 * the written word (spec 011).
 */
export function AccountSettings({ part }: Readonly<{ part: 'account' | 'data' }>) {
  const { viewer, toast } = useConsole();
  const open = useSheet();
  const [shownName, setShownName] = useState(viewer.name);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(viewer.name ?? '');
  const [deleting, setDeleting] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      const me = await call<{ name: string | null }>('POST', '/v1/me/name', { name });
      setShownName(me.name);
      setEditing(false);
      toast(m.toast_saved());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function signOut() {
    await silenceHere();
    await postJson('/auth/sign-out').catch(() => null);
    window.location.href = '/';
  }

  if (part === 'data')
    return (
      <>
        <div className="sec-h">
          <h3>{m.settings_data()}</h3>
        </div>
        <div className="srows">
          <div className="srow">
            <div className="body">
              <b>{m.account_export()}</b>
              <small>{m.account_export_hint()}</small>
            </div>
            <a className="btn sm" href="/v1/me/export" download>
              {m.account_export_do()}
            </a>
          </div>
          <div className="srow">
            <div className="body">
              <b>{m.export_choose_title()}</b>
              <small>{m.export_choose_hint()}</small>
            </div>
            <button className="btn sm" type="button" onClick={() => open('export')}>
              {m.export_choose()}
            </button>
          </div>
          <TakeOver />
        </div>
      </>
    );

  return (
    <>
      <div className="sec-h">
        <h3>{m.settings_account()}</h3>
      </div>
      <div className="srows">
        <PhotoRow />
        <div className="srow">
          {editing ? (
            <form className="form row body" onSubmit={save}>
              <label className="field">
                <span>{m.account_name()}</span>
                <input
                  className="finp"
                  value={name}
                  maxLength={80}
                  autoComplete="name"
                  autoFocus
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <button className="btn sm pri" type="submit">
                {m.save()}
              </button>
              <button className="btn sm ghost" type="button" onClick={() => setEditing(false)}>
                {m.cancel()}
              </button>
            </form>
          ) : (
            <>
              <div className="body">
                <b>{shownName ?? viewer.email}</b>
                <small>
                  {shownName ? `${viewer.email} · ` : ''}
                  {m.account_terms_on({ date: formatDate(viewer.termsAcceptedAt.slice(0, 10)) })}
                </small>
              </div>
              <button className="btn sm" type="button" onClick={() => setEditing(true)}>
                {m.edit()}
              </button>
            </>
          )}
        </div>
        <div className="srow">
          <div className="body">
            <b>{m.lang_label()}</b>
            <small>{m.account_lang_hint()}</small>
          </div>
          <LangSwitch signedIn />
        </div>
        <div className="srow">
          <div className="body">
            <b>{m.account_theme()}</b>
            <small>{m.account_theme_hint()}</small>
          </div>
          <button className="btn sm" type="button" onClick={setTheme}>
            {m.account_theme_switch()}
          </button>
        </div>
        <MascotRow />
        <IdentityRow />
      </div>
      <Applications />
      <MyDevices />
      <div className="srows srows-end">
        <div className="srow">
          <div className="body">
            <b>{m.sign_out()}</b>
          </div>
          <button className="btn sm" type="button" onClick={() => void signOut()}>
            {m.sign_out()}
          </button>
        </div>
        <div className="srow danger">
          <div className="body">
            <b>{m.account_delete()}</b>
            <small>{m.account_delete_hint()}</small>
          </div>
          <button className="btn sm" type="button" onClick={() => setDeleting(true)}>
            {m.account_delete_open()}
          </button>
        </div>
      </div>
      {deleting ? <DeleteAccount onClose={() => setDeleting(false)} /> : null}
    </>
  );
}

const MyDevices = () => <Devices state={useDevices()} />;

/** The mockup's `confirmBox` with a typed word: nothing goes before the word is written. */
function DeleteAccount({ onClose }: Readonly<{ onClose: () => void }>) {
  const word = m.account_delete_word();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', close);
    box.current?.querySelector('input')?.focus();
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call('DELETE', '/v1/me', { confirm: typed.trim() });
      window.location.href = '/sign-in?deleted=1';
    } catch (e) {
      const spaces = e instanceof ApiError ? e.details.spaces : undefined;
      setError(
        e instanceof ApiError && e.code === 'account_last_owner' && Array.isArray(spaces)
          ? m.error_account_last_owner({ spaces: spaces.join(', ') })
          : failure(e),
      );
      setBusy(false);
    }
  }

  return (
    <>
      <div className="scrim on" onClick={onClose} />
      <div
        className="modal on"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="del-title"
        ref={box}
      >
        <h2 id="del-title">{m.account_delete_title()}</h2>
        <p>{m.account_delete_body({ word })}</p>
        <form onSubmit={confirm}>
          <input
            className="finp"
            style={{ marginTop: 12 }}
            value={typed}
            placeholder={word}
            aria-label={word}
            autoComplete="off"
            onChange={(e) => setTyped(e.target.value)}
          />
          {error ? (
            <p className="err" role="alert" style={{ marginTop: 10 }}>
              {error}
            </p>
          ) : null}
          <div className="acts">
            <button
              className="btn pri danger"
              type="submit"
              disabled={busy || typed.trim() !== word}
            >
              {m.account_delete_confirm()}
            </button>
            <button className="btn" type="button" onClick={onClose}>
              {m.account_keep()}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

/** Which Google account opens this account, to join or to leave (spec 060). */
function IdentityRow() {
  const { space, toast } = useConsole();
  const [identity, setIdentity] = useState<{ ready: boolean; email: string | null } | null>(null);
  useEffect(() => {
    void call<{ ready: boolean; email: string | null }>('GET', '/v1/me/identity')
      .then(setIdentity)
      .catch(() => null);
    const url = new URL(window.location.href);
    const said = url.searchParams.get('identity');
    if (!said) return;
    url.searchParams.delete('identity');
    window.history.replaceState(window.history.state, '', url);
    toast(
      said === 'joined'
        ? m.identity_joined()
        : said === 'taken'
          ? m.identity_taken()
          : m.identity_failed(),
      said === 'joined' ? {} : { refused: true },
    );
    // Said once, when the page opens.
  }, []);
  if (!identity || (!identity.ready && !identity.email)) return null;
  async function leave() {
    try {
      await call('DELETE', '/v1/me/identity');
      setIdentity((g) => g && { ...g, email: null });
      toast(m.identity_left());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  return (
    <div className="srow">
      <Icon name={BRANDS.identity!.icon} />
      <div className="body">
        <b>{m.identity_row()}</b>
        <small>
          {identity.email ? m.identity_row_on({ email: identity.email }) : m.identity_row_off()}
        </small>
      </div>
      {identity.email ? (
        <button className="btn sm" type="button" onClick={() => void leave()}>
          {m.identity_row_leave()}
        </button>
      ) : (
        <a
          className="btn sm"
          href={`/auth/identity/start?join=${encodeURIComponent(`/s/${space.id}/settings?tab=account`)}`}
        >
          {m.identity_row_join()}
        </a>
      )}
    </div>
  );
}

const MASCOT_NAME: Record<MascotKind, () => string> = {
  panda: m.mascot_panda,
  weaver: m.mascot_weaver,
  ball: m.mascot_ball,
  cat: m.mascot_cat,
};

/** The face one speaks to, the same on every device (spec 061). */
function MascotRow() {
  const { viewer, toast } = useConsole();
  const router = useRouter();
  const [chosen, setChosen] = useState<MascotKind>(viewer.mascot);
  async function choose(mascot: MascotKind) {
    const before = chosen;
    setChosen(mascot);
    try {
      await call('POST', '/v1/me/mascot', { mascot });
      await router.invalidate();
    } catch (error) {
      setChosen(before);
      toast(failure(error), { refused: true });
    }
  }
  return (
    <div className="srow mascots">
      <div className="body">
        <b>{m.mascot_title()}</b>
        <small>{m.mascot_hint()}</small>
      </div>
      <div role="radiogroup" aria-label={m.mascot_title()}>
        {MASCOT_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={kind === chosen}
            className={kind === chosen ? 'on' : ''}
            onClick={() => void choose(kind)}
          >
            <Mascot kind={kind} mood={kind === chosen ? 'joy' : 'listen'} />
            {MASCOT_NAME[kind]()}
          </button>
        ))}
      </div>
    </div>
  );
}
