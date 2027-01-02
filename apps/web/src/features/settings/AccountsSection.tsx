import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { BRANDS, Icon, type IconName } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { formatWhen } from '@/shared/words/format.ts';
import { Sure } from '@/shared/ui/Sure.tsx';
import * as m from '@/paraglide/messages.js';

interface Linked {
  kind: string;
  id: string;
  name: string;
  logo: string | null;
  account: string;
  way: 'agreement' | 'key' | 'address' | 'code' | 'hand';
  writes: boolean;
  state: 'open' | 'paused' | 'broken';
  usedAt: string | null;
  asked: boolean | null;
  can: { pause: boolean; leave: boolean };
  uses: string[];
}
const WAY: Record<Linked['way'], () => string> = {
  agreement: m.linked_way_agreement,
  key: m.linked_way_key,
  address: m.linked_way_address,
  code: m.linked_way_code,
  hand: m.linked_way_hand,
};
const STATE: Record<Linked['state'], [string, () => string]> = {
  open: ['ok', m.linked_open],
  paused: ['', m.linked_paused],
  broken: ['bad', m.linked_broken],
};
const LOGO: Record<string, string> = {
  files: 'drive',
  calendar: 'calendar',
  messenger: 'messenger',
};
const logoOf = (one: Linked): IconName =>
  (one.logo && BRANDS[LOGO[one.logo] ?? one.logo]?.icon) ||
  (one.kind === 'site' ? 'i-globe' : one.kind === 'calendar' ? 'i-cal' : 'i-plug');
const at = (one: Linked) => `/v1/me/linked/${one.kind}/${encodeURIComponent(one.id)}`;

/** Everything connected, on one page (spec 109): what uses it, paused or disconnected from there. */
export function AccountsSection() {
  const { space, revision, refresh, toast } = useConsole();
  const [all, setAll] = useState<{ linked: Linked[]; silent: string[] } | null>();
  const [made, setMade] = useState(false);
  const [computer, setComputer] = useState(false);
  const [leaving, setLeaving] = useState<Linked | 'browser' | 'computer' | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let here = true;
    void call<{ linked: Linked[]; silent: string[] }>('GET', '/v1/me/linked').then(
      (r) => here && setAll(r),
      () => here && setAll(null),
    );
    // No browser on this installation: nothing to say of it.
    void call<{ made: boolean }>('GET', '/v1/me/browser').then(
      (r) => here && setMade(r.made),
      () => undefined,
    );
    void call<{ made: boolean }>('GET', '/v1/me/computer').then(
      (r) => here && setComputer(r.made),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [revision, version]);

  async function act(run: () => Promise<string>) {
    try {
      toast(await run());
      setVersion((v) => v + 1);
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  if (all === undefined)
    return (
      <div className="srv" aria-busy="true">
        <div className="blk srv-wait">
          {[0, 1, 2].map((i) => (
            <i key={i} />
          ))}
        </div>
      </div>
    );
  if (!all)
    return (
      <div className="blk pad" role="alert">
        <p>{m.linked_unread()}</p>
        <button className="btn sm" type="button" onClick={() => setVersion((v) => v + 1)}>
          {m.linked_again()}
        </button>
      </div>
    );
  const sites = all.linked.filter((l) => l.kind === 'site');
  const groups = [
    { name: m.linked_accounts(), rows: all.linked.filter((l) => l.kind !== 'site') },
    { name: m.linked_sites(), rows: sites },
  ].filter((g) => g.rows.length);

  const set = (one: Linked, patch: { paused?: boolean; asked?: boolean }) =>
    act(async () => {
      await call('PATCH', at(one), patch);
      return m.toast_saved();
    });
  return (
    <div className="srv linked">
      <p className="lead">{m.linked_lead()}</p>
      {all.silent.length ? (
        <p className="fnote" role="status">
          {m.linked_silent()}
        </p>
      ) : null}
      {groups.length ? null : (
        <div className="blk empty big">
          <b>{m.linked_none()}</b>
          <p>{m.linked_none_hint()}</p>
          <Link
            className="btn"
            to="/s/$space/settings"
            params={{ space: space.id }}
            search={{ tab: 'services' }}
          >
            {m.linked_connect()}
          </Link>
        </div>
      )}
      {groups.map((g) => (
        <section key={g.name} aria-label={g.name}>
          <div className="sec-h">
            <h3>{g.name}</h3>
            <span className="n">{g.rows.length}</span>
          </div>
          <div className="blk">
            {g.rows.map((one) => (
              <div key={`${one.kind}:${one.id}`} className="srv-row">
                <div className="crow">
                  <span className="lg">
                    <Icon name={logoOf(one)} />
                  </span>
                  <div className="body">
                    <div className="ttl">
                      <b>{one.name}</b>
                      <span className={`state ${STATE[one.state][0]}`}>
                        <i />
                        {STATE[one.state][1]()}
                      </span>
                    </div>
                    <p>
                      {[
                        one.account,
                        WAY[one.way](),
                        one.kind === 'site' || one.kind === 'ai'
                          ? ''
                          : one.writes
                            ? m.linked_writes()
                            : m.linked_reads(),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p>
                      {[
                        one.usedAt ? m.linked_used({ when: formatWhen(one.usedAt) }) : '',
                        one.uses.length ? m.linked_by({ names: one.uses.join(', ') }) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {one.state === 'broken' ? (
                      <Link
                        className="btn sm"
                        to="/s/$space/settings"
                        params={{ space: space.id }}
                        search={{ tab: one.kind === 'ai' ? 'my-ai' : 'services' }}
                      >
                        {m.linked_mend()}
                      </Link>
                    ) : null}
                    {one.asked === null ? null : (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={one.asked}
                          onChange={(e) => void set(one, { asked: e.target.checked })}
                        />
                        {m.linked_asked()}
                      </label>
                    )}
                  </div>
                  <div className="crow-acts">
                    {one.can.leave ? (
                      <button
                        className="btn sm ghost"
                        type="button"
                        onClick={() => setLeaving(one)}
                        aria-label={m.linked_leave_one({ name: one.name })}
                      >
                        {one.kind === 'site' ? m.linked_forget() : m.linked_leave()}
                      </button>
                    ) : null}
                    {one.can.pause ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={one.state !== 'paused'}
                        aria-label={m.linked_on({ name: one.name })}
                        className={`sw${one.state === 'paused' ? ' off' : ''}`}
                        onClick={() => void set(one, { paused: one.state !== 'paused' })}
                      />
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      {made ? (
        <p className="fnote">
          {m.linked_browser()}{' '}
          <button className="btn sm ghost" type="button" onClick={() => setLeaving('browser')}>
            {m.linked_browser_erase()}
          </button>
        </p>
      ) : null}
      {computer ? (
        <p className="fnote">
          {m.computer_here()}{' '}
          <button className="btn sm ghost" type="button" onClick={() => setLeaving('computer')}>
            {m.computer_erase()}
          </button>
        </p>
      ) : null}
      {leaving === 'computer' ? (
        <Sure
          title={m.computer_erase_sure()}
          stops={[m.computer_erase_stops()]}
          stays={[m.computer_erase_stays()]}
          action={m.computer_erase()}
          onYes={async () => {
            await act(async () => {
              await call('DELETE', '/v1/me/computer');
              setComputer(false);
              return m.computer_gone();
            });
            setLeaving(null);
          }}
          onClose={() => setLeaving(null)}
        />
      ) : leaving ? (
        <Sure
          title={
            leaving === 'browser'
              ? m.linked_browser_sure()
              : leaving.kind === 'site'
                ? m.linked_forget_sure({ name: leaving.name })
                : m.linked_sure({ name: leaving.name })
          }
          stops={
            leaving === 'browser'
              ? [m.linked_browser_stops()]
              : [
                  leaving.kind === 'site' ? m.linked_stops_site() : m.linked_stops_open(),
                  ...(leaving.uses.length
                    ? [m.linked_stops_routines({ names: leaving.uses.join(', ') })]
                    : []),
                ]
          }
          stays={[m.linked_stays()]}
          action={
            leaving === 'browser'
              ? m.linked_browser_erase()
              : leaving.kind === 'site'
                ? m.linked_forget()
                : m.linked_leave()
          }
          onYes={async () => {
            await act(async () => {
              if (leaving === 'browser') {
                await call('DELETE', '/v1/me/browser');
                setMade(false);
                return m.linked_browser_gone();
              }
              const { paused } = await call<{ paused: string[] }>('DELETE', at(leaving));
              return paused.length
                ? m.linked_gone_routines({ name: leaving.name, names: paused.join(', ') })
                : m.linked_gone({ name: leaving.name });
            });
            setLeaving(null);
            void refresh();
          }}
          onClose={() => setLeaving(null)}
        />
      ) : null}
    </div>
  );
}
