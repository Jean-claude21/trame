import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import { Entry, ErrorLine } from '@/shell/Entry.tsx';
import * as m from '@/paraglide/messages.js';

type Access = 'edit' | 'propose' | 'read';
const ACCESSES: Access[] = ['edit', 'propose', 'read'];
const ACCESS_NAME: Record<Access, () => string> = {
  edit: m.assistant_access_edit,
  propose: m.assistant_access_propose,
  read: m.assistant_access_read,
};
const ACCESS_TEXT: Record<Access, () => string> = {
  edit: m.connect_access_edit,
  propose: m.connect_access_propose,
  read: m.connect_access_read,
};

export const Route = createFileRoute('/connect')({
  validateSearch: (search: Record<string, unknown>) => ({
    r: typeof search.r === 'string' && /^[0-9a-f-]{36}$/.test(search.r) ? search.r : '',
  }),
  head: () => ({ meta: [{ title: `${m.connect_title()} · ${m.meta_title()}` }] }),
  component: Connect,
});

/**
 * The consent screen an assistant sends the person to (spec 012): which assistant, as whom, what
 * it may do; allow or refuse, then back to the assistant.
 */
function Connect() {
  const { r } = Route.useSearch();
  const { viewer } = Route.useRouteContext();
  const [request, setRequest] = useState<{ clientName: string; redirectHost: string } | null>();
  const [access, setAccess] = useState<Access>('edit');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!viewer || !r) {
      setRequest(null);
      return;
    }
    fetch(`/v1/oauth/requests/${r}`, { credentials: 'same-origin' })
      .then(async (res) => setRequest(res.ok ? await res.json() : null))
      .catch(() => setRequest(null));
  }, [viewer, r]);

  async function answer(approve: boolean) {
    setBusy(true);
    setError(null);
    const response = await postJson(`/v1/oauth/requests/${r}`, { approve, access });
    if (response.ok) {
      window.location.href = ((await response.json()) as { redirect: string }).redirect;
      return;
    }
    setError(errorText(await errorCode(response)));
    setBusy(false);
  }

  if (!viewer) {
    const next = encodeURIComponent(`/connect?r=${r}`);
    return (
      <Entry>
        <h1>{m.connect_title()}</h1>
        <p className="lead">{m.connect_sign_in_lead()}</p>
        <a className="btn pri lg full" href={`/sign-in?next=${next}`}>
          {m.connect_sign_in()}
        </a>
        <a className="btn lg full gap" href={`/sign-up?next=${next}`}>
          {m.connect_sign_up()}
        </a>
      </Entry>
    );
  }
  if (request === undefined)
    return (
      <Entry signedIn>
        <p className="muted">{m.connect_loading()}</p>
      </Entry>
    );
  if (request === null)
    return (
      <Entry signedIn>
        <h1>{m.connect_title()}</h1>
        <p className="lead">{m.connect_expired()}</p>
        <a className="btn lg full" href="/">
          {m.invite_home()}
        </a>
      </Entry>
    );

  return (
    <Entry signedIn>
      <h1>{m.connect_heading({ name: request.clientName })}</h1>
      <p className="lead">{m.connect_lead({ name: request.clientName, email: viewer.email })}</p>
      <fieldset className="choice">
        <legend>{m.connect_access_legend()}</legend>
        {ACCESSES.map((k) => (
          <label key={k} className={`opt${access === k ? ' on' : ''}`}>
            <input
              type="radio"
              name="access"
              value={k}
              checked={access === k}
              onChange={() => setAccess(k)}
            />
            <span>
              <b>{ACCESS_NAME[k]()}</b>
              <small>{ACCESS_TEXT[k]()}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="note invite-note">{m.connect_rules()}</div>
      <p className="muted invite-to">{m.connect_back({ host: request.redirectHost })}</p>
      <ErrorLine text={error} />
      <button
        className="btn pri lg full"
        type="button"
        disabled={busy}
        onClick={() => void answer(true)}
      >
        {m.connect_allow()}
      </button>
      <button
        className="btn ghost lg full gap"
        type="button"
        disabled={busy}
        onClick={() => void answer(false)}
      >
        {m.connect_refuse()}
      </button>
    </Entry>
  );
}
