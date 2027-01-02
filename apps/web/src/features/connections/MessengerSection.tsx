import { useEffect, useState } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';

export interface MessengerStatus {
  configured: boolean;
  bot: string | null;
  linked: boolean;
  space: string | null;
}

/**
 * Settings › Services › Telegram (mockup `services`, spec 015): a code to send to the bot, then the
 * space where messages arrive. Everything sent is kept as a note; the person's AI files it later.
 */
export function MessengerSection({
  status,
  setStatus,
}: Readonly<{ status: MessengerStatus; setStatus: (now: MessengerStatus) => void }>) {
  const { spaces, toast } = useConsole();
  const [code, setCode] = useState<{ code: string; link: string } | null>(null);
  // While a code is shown, look again when the person comes back from Telegram (no polling).
  useEffect(() => {
    if (!code) return;
    const back = () =>
      void call<MessengerStatus>('GET', '/v1/messenger').then((s) => {
        setStatus(s);
        if (s.linked) setCode(null);
      });
    window.addEventListener('focus', back);
    return () => window.removeEventListener('focus', back);
  }, [code, setStatus]);

  async function ask() {
    try {
      setCode(await call<{ code: string; link: string }>('POST', '/v1/messenger/code'));
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function check() {
    const s = await call<MessengerStatus>('GET', '/v1/messenger');
    setStatus(s);
    if (s.linked) setCode(null);
    else toast(m.messenger_not_yet());
  }
  async function arrive(space: string) {
    try {
      setStatus(await call<MessengerStatus>('POST', '/v1/messenger', { space }));
      toast(m.messenger_space_set());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function unlink() {
    try {
      setStatus(await call<MessengerStatus>('DELETE', '/v1/messenger'));
      toast(m.messenger_unlinked());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  const writable = spaces.filter((s) => s.role !== 'read');

  return (
    <div className="crow">
      <span className="lg">
        <Icon name={BRANDS.messenger!.icon} />
      </span>
      <div className="body">
        <div className="ttl">
          <b>{BRANDS.messenger!.name}</b>
          {status.linked ? (
            <span className="state ok">
              <i />
              {m.messenger_linked()}
            </span>
          ) : null}
        </div>
        <p>{m.messenger_lead()}</p>
        {!status.configured ? (
          <p className="muted">{m.messenger_unavailable()}</p>
        ) : status.linked ? (
          writable.length > 1 ? (
            <label className="field" style={{ maxWidth: 260 }}>
              <span>{m.messenger_arrive()}</span>
              <select
                className="finp"
                value={status.space ?? ''}
                onChange={(e) => void arrive(e.target.value)}
              >
                {writable.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null
        ) : code ? (
          <div className="steps">
            <div>
              <span>
                {m.messenger_step_open()}{' '}
                <a href={code.link} target="_blank" rel="noreferrer">
                  @{status.bot}
                </a>
              </span>
            </div>
            <div>
              <span>
                {m.messenger_step_send()} <b className="num">{code.code}</b>
                {m.messenger_step_minutes()}
              </span>
            </div>
          </div>
        ) : null}
      </div>
      <div className="crow-acts">
        {!status.configured ? null : status.linked ? (
          <button className="btn sm ghost" type="button" onClick={() => void unlink()}>
            {m.messenger_unlink()}
          </button>
        ) : code ? (
          <button className="btn sm pri" type="button" onClick={() => void check()}>
            {m.messenger_done()}
          </button>
        ) : (
          <button className="btn sm pri" type="button" onClick={() => void ask()}>
            {m.service_connect()}
          </button>
        )}
      </div>
    </div>
  );
}
