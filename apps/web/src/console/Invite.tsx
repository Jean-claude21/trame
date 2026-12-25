import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import { call, type Invitation, type Space } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { formatDate } from './format.ts';
import { ROLE_NAME } from './roles.ts';
import * as m from '@/paraglide/messages.js';

const INVITE_ROLES = ['read', 'propose', 'edit'] as const;
/** Said to the person who invites, of the person invited. */
const THEIR_ROLE = {
  read: m.invite_role_read,
  propose: m.invite_role_propose,
  edit: m.invite_role_edit,
};

/** Copies the invitation's link, to send wherever one talks (spec 077). It opens for that address only. */
export function CopyLink({
  space,
  invitation,
  main,
}: Readonly<{ space: string; invitation: string; main?: boolean }>) {
  const { toast } = useConsole();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  async function copy() {
    setBusy(true);
    try {
      const made =
        link ||
        (await call<{ link: string }>('POST', `/v1/spaces/${space}/invitations/${invitation}/link`))
          .link;
      setLink(made);
      await navigator.clipboard.writeText(made);
      toast(m.invite_copied());
    } catch (error) {
      // The browser may refuse the clipboard: the link then shows, to be taken by hand.
      if (!(error instanceof DOMException)) toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className={main ? 'btn sm pri' : 'btn sm'}
        type="button"
        disabled={busy}
        onClick={() => void copy()}
      >
        <Icon name="i-copy" />
        {m.invite_copy()}
      </button>
      {link ? (
        <input
          className="finp inv-link"
          readOnly
          value={link}
          aria-label={m.invite_link()}
          onFocus={(e) => e.target.select()}
        />
      ) : null}
    </>
  );
}

/** Invites an address with a role, then gives its link. */
export function InviteForm({
  space,
  onInvited,
}: Readonly<{ space: Pick<Space, 'id'>; onInvited?: () => void }>) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<(typeof INVITE_ROLES)[number]>('propose');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<(Invitation & { mailed: boolean }) | null>(null);
  async function invite(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setSent(await call('POST', `/v1/spaces/${space.id}/invitations`, { email, role }));
      setEmail('');
      onInvited?.();
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form" onSubmit={(e) => void invite(e)}>
      {sent ? (
        <div className="inv-sent" role="status">
          <p>
            {sent.mailed
              ? m.toast_invited({ email: sent.email })
              : m.invite_not_mailed({ email: sent.email })}{' '}
            {m.invite_link_hint({ email: sent.email })}
          </p>
          <CopyLink space={space.id} invitation={sent.id} main={!sent.mailed} key={sent.id} />
        </div>
      ) : null}
      <label className="field">
        <span>{m.email_label()}</span>
        <input
          className="finp"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="off"
        />
      </label>
      <label className="field">
        <span>{m.invite_role()}</span>
        <select
          className="finp"
          value={role}
          onChange={(e) => setRole(e.target.value as typeof role)}
        >
          {INVITE_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_NAME[r]()}
            </option>
          ))}
        </select>
      </label>
      <p className="hint">
        {THEIR_ROLE[role]()} {m.invite_mail_hint()}
      </p>
      {error ? (
        <p className="err" role="alert">
          {error}
        </p>
      ) : null}
      <div className="acts">
        <button className="btn sm pri" type="submit" disabled={busy}>
          {m.invite_send()}
        </button>
      </div>
    </form>
  );
}

/** « Inviter », from the space's bar and right after the space is made. */
export function InviteModal({ fresh, onClose }: Readonly<{ fresh: boolean; onClose: () => void }>) {
  const { space, refresh } = useConsole();
  const [any, setAny] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', key);
    box.current?.querySelector('input')?.focus();
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <>
      <div className="scrim on" onClick={onClose} />
      <div
        className="modal on"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inv-title"
        ref={box}
      >
        <h3 id="inv-title">
          {fresh ? m.invite_fresh({ space: space.name }) : m.invite_into({ space: space.name })}
        </h3>
        <p className="muted">{fresh ? m.invite_fresh_lead() : m.invite_into_lead()}</p>
        <InviteForm
          space={space}
          onInvited={() => {
            setAny(true);
            void refresh();
          }}
        />
        <button className="btn ghost sm inv-later" type="button" onClick={onClose}>
          {any ? m.invite_finished() : fresh ? m.invite_later() : m.close()}
        </button>
      </div>
    </>
  );
}

/** One invitation still waiting, with its link. */
export function PendingInvitation({
  space,
  invitation,
  onCancel,
}: Readonly<{ space: string; invitation: Invitation; onCancel: () => void }>) {
  return (
    <div className="it inv">
      <span className="body">
        <b>{invitation.email}</b>
        <small>
          {ROLE_NAME[invitation.role]()} ·{' '}
          {m.invite_until({ date: formatDate(invitation.expiresAt.slice(0, 10)) })}
        </small>
      </span>
      <span className="end inv-acts">
        <CopyLink space={space} invitation={invitation.id} />
        <button className="btn sm ghost" type="button" onClick={onCancel}>
          {m.invite_cancel()}
        </button>
      </span>
    </div>
  );
}
