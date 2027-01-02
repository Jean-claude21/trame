import { useState, type FormEvent } from 'react';
import { Icon, mailLogo } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { SheetHead } from '@/shared/ui/SheetHead.tsx';
import { TOOL_STATE, useAddTool, useSheet } from '@/features/connections/index.ts';
import { troubleOf, type Tool } from '@/shared/data/tools.ts';
import { BoxLogo } from './MailRow.tsx';
import { isOpen, type Mail } from './mail.ts';
import { useMail } from './MailSheet.tsx';
import * as m from '@/paraglide/messages.js';

interface Server {
  host: string;
  port: number;
}
interface Servers {
  user: string;
  imap: Server;
  smtp: Server;
  sure: 'known' | 'guess' | 'closed' | 'local';
}
const asked = (s: Server) => `${s.host}:${s.port}`;
const addressOf = (email: string, user: string, imap: string, smtp: string) =>
  `imaps://${encodeURIComponent(user)}@${imap.trim()}?smtp=${smtp.trim()}&email=${encodeURIComponent(email)}`;

/** Every way to connect one more mailbox: a sign-in where there is one, an address for any other. */
export function AddBoxes({ mail }: Readonly<{ mail: Mail }>) {
  const { add, busy } = useAddTool(() => location.pathname);
  return (
    <>
      {mail.offers.map((o) => (
        <div key={o.id} className="boxc">
          <Icon className="bl" name={mailLogo(o.id, null)} />
          <div className="g">
            <b>{o.name}</b>
            <small>{o.ready ? m.mail_add_known() : m.tools_unavailable()}</small>
          </div>
          <button
            className="btn sm pri"
            type="button"
            disabled={busy || !o.ready}
            onClick={() =>
              void add({ name: o.name, address: o.address, auth: 'oauth', preset: o.id })
            }
          >
            {m.service_connect()}
          </button>
        </div>
      ))}
      <AnyBox />
    </>
  );
}

/** Any mailbox, by its address and its password: the servers are found from the address. */
function AnyBox() {
  const { refresh, toast } = useConsole();
  const open = useSheet();
  const [email, setEmail] = useState('');
  const [servers, setServers] = useState<Servers | null>(null);
  const [imap, setImap] = useState('');
  const [smtp, setSmtp] = useState('');
  const [user, setUser] = useState('');
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const none = servers?.sure === 'closed' || servers?.sure === 'local';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!servers) {
        const found = await call<Servers>('POST', '/v1/me/mail/servers', { email });
        setServers(found);
        setImap(asked(found.imap));
        setSmtp(asked(found.smtp));
        setUser(found.user);
        return;
      }
      const tool = await call<Tool>('POST', '/v1/me/tools', {
        name: name.trim() || email,
        kind: 'mail',
        address: addressOf(email, user, imap, smtp),
        auth: 'key',
        key,
      });
      if (tool.state !== 'connected') {
        // Not opened: nothing half made is left behind, and the form stays as it is.
        await call('DELETE', `/v1/me/tools/${tool.id}`);
        setError(tool.detail === 'sign_in' ? m.mail_add_refused() : troubleOf(tool));
        return;
      }
      toast(m.toast_tool_added({ name: tool.name }));
      setEmail('');
      setServers(null);
      setName('');
      setKey('');
      await refresh();
      open('mail-boxes');
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="boxc any" onSubmit={(e) => void submit(e)}>
      <Icon className="ico bl" name={mailLogo(null, email)} />
      <div className="g">
        <b>{m.mail_add_any()}</b>
        <small>{m.mail_add_any_lead()}</small>
        <label className="field">
          <span>{m.mail_add_email()}</span>
          <input
            className="finp"
            type="email"
            required
            maxLength={320}
            autoComplete="off"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value.trim());
              setServers(null);
              setError(null);
            }}
          />
        </label>
        {servers && none ? (
          <p className="note" role="status">
            {servers.sure === 'local' ? m.mail_add_local() : m.mail_add_closed()}
          </p>
        ) : null}
        {servers && !none ? (
          <>
            <label className="field">
              <span>{m.mail_add_key()}</span>
              <input
                className="finp"
                type="password"
                required
                autoComplete="off"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
              <small className="muted">{m.mail_add_key_hint()}</small>
            </label>
            <label className="field">
              <span>{m.mail_add_name()}</span>
              <input
                className="finp"
                maxLength={60}
                value={name}
                placeholder={email.slice(0, 60)}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <details open={servers.sure === 'guess'}>
              <summary>{m.mail_add_servers()}</summary>
              {servers.sure === 'guess' ? (
                <small className="muted">{m.mail_add_guess()}</small>
              ) : null}
              {(
                [
                  [m.mail_add_user(), user, setUser],
                  [m.mail_add_in(), imap, setImap],
                  [m.mail_add_out(), smtp, setSmtp],
                ] as const
              ).map(([label, value, set]) => (
                <label key={label} className="field">
                  <span>{label}</span>
                  <input
                    className="finp"
                    required
                    spellCheck={false}
                    value={value}
                    onChange={(e) => set(e.target.value)}
                  />
                </label>
              ))}
            </details>
          </>
        ) : null}
        {error ? (
          <p className="err" role="alert">
            {error}
          </p>
        ) : null}
        {none ? null : (
          <button
            className={`btn sm${servers ? ' pri' : ''}`}
            type="submit"
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? m.mail_add_trying() : servers ? m.service_connect() : m.mail_add_next()}
          </button>
        )}
      </div>
    </form>
  );
}

/** « Boîtes »: those connected, one more, what matters to the person, and what is kept. */
export function BoxesSheet() {
  const { refresh, toast, revision } = useConsole();
  const open = useSheet();
  const mail = useMail(revision);
  const [rule, setRule] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function set(body: Record<string, unknown>, done: string) {
    setBusy(true);
    try {
      await call('PUT', '/v1/me/mail/settings', body);
      await refresh();
      setRule(null);
      toast(done);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="sheet on mail" aria-label={m.mail_boxes()} aria-busy={!mail}>
      <SheetHead title={m.mail_boxes()} />
      {mail ? (
        <div className="sh-b">
          {mail.boxes.map((b) => (
            <div key={b.id} className="boxc">
              <BoxLogo box={b} />
              <div className="g">
                <b>{b.name}</b>
                {b.email && b.email !== b.name ? <small>{b.email}</small> : null}
                <span className={`state ${isOpen(b) ? 'ok' : 'warn'}`}>
                  <i />
                  {b.paused ? m.tool_state_paused() : TOOL_STATE[b.state]()}
                </span>
                {mail.box === b.id && mail.boxes.length > 1 ? (
                  <small>{m.mail_box_default()}</small>
                ) : null}
              </div>
              <div className="acts">
                {mail.box !== b.id && isOpen(b) ? (
                  <button
                    className="btn sm"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void set({ box: b.id }, m.mail_box_default_set({ name: b.name }))
                    }
                  >
                    {m.mail_box_make_default()}
                  </button>
                ) : null}
                <button
                  className="btn sm ghost"
                  type="button"
                  aria-label={`${m.tool_open()} · ${b.name}`}
                  onClick={() => open(`tool:${b.id}`)}
                >
                  {m.tool_open()}
                </button>
              </div>
            </div>
          ))}
          <div className="sh-sec">{m.mail_add()}</div>
          <AddBoxes mail={mail} />
          <div className="sh-sec">{m.mail_rule()}</div>
          <form
            className="rules"
            onSubmit={(e) => {
              e.preventDefault();
              void set({ rule: rule ?? mail.rule }, m.mail_rule_kept());
            }}
          >
            <textarea
              className="finp"
              rows={4}
              maxLength={2000}
              aria-label={m.mail_rule()}
              placeholder={m.mail_rule_hint()}
              value={rule ?? mail.rule}
              onChange={(e) => setRule(e.target.value)}
            />
            <button
              className="btn sm"
              type="submit"
              disabled={busy || rule === null || rule === mail.rule}
            >
              {m.save()}
            </button>
          </form>
          <div className="sh-sec">{m.mail_keeps()}</div>
          <p className="note">{m.mail_keeps_lead()}</p>
        </div>
      ) : null}
    </aside>
  );
}
