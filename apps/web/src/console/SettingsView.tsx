import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { BRANDS, Icon } from '@trame/design';
import { call, type Invitation, type Member, type Role, type Routine } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { formatDate } from './format.ts';
import { CalendarSection } from './CalendarSection.tsx';
import { PageHead, ROLE_NAME } from './Shell.tsx';
import { connectDrive, useDrive } from './FilesView.tsx';
import { AccountSettings } from './AccountSettings.tsx';
import type { Access } from './access.ts';
import { AccessSection } from './AccessSection.tsx';
import { RoutinesSection } from './RoutinesSection.tsx';
import { OnDevice } from './OnDevice.tsx';
import { PlanSection } from './PlanSection.tsx';
import { Sure } from './Sure.tsx';
import { DriveCopy } from './DriveCopy.tsx';
import { Habits } from './Habits.tsx';
import { Tidy } from './Tidy.tsx';
import { ToolsSection } from './ToolsSection.tsx';
import { MessengerSection } from './MessengerSection.tsx';
import { TypeOptions } from './TypeOptions.tsx';
import * as m from '@/paraglide/messages.js';

const INVITE_ROLES = ['read', 'propose', 'edit'] as const;
const ROLE_HINT: Record<Role, () => string> = {
  read: m.role_read_explained,
  propose: m.role_propose_explained,
  edit: m.role_edit_explained,
  owner: m.role_owner_explained,
};

/** The settings, one tab at a time (audit 028): each tab one question. */
export const SETTINGS_TABS = [
  'space',
  'access',
  'routines',
  'services',
  'data',
  'plan',
  'account',
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
const TAB_NAME: Record<SettingsTab, () => string> = {
  space: m.settings_tab_space,
  access: m.settings_tab_access,
  routines: m.settings_tab_routines,
  services: m.settings_tab_services,
  data: m.settings_tab_data,
  plan: m.settings_tab_plan,
  account: m.settings_tab_account,
};

/** Settings of the space and of the account; members, roles and invitations (spec 003). */
export function SettingsView({
  tab,
  paid,
  members,
  invitations,
  routines,
  accesses,
  url,
}: Readonly<{
  tab: SettingsTab;
  /** Back from the store: the offer paid there. */
  paid?: string | undefined;
  members: Member[];
  invitations: Invitation[];
  routines: Routine[];
  accesses: Access[];
  url: string;
}>) {
  const { viewer, space, structure, refresh, toast } = useConsole();
  const capture = structure.types.find((t) => t.id === space.captureTypeId);
  const navigate = useNavigate();
  const owner = space.role === 'owner';
  const shared = space.kind === 'shared';
  const [name, setName] = useState(space.name);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<(typeof INVITE_ROLES)[number]>('propose');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  // On a phone the row of tabs scrolls: the one open is brought into view.
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = tabs.current;
    const open = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && open) row.scrollLeft = open.offsetLeft - (row.clientWidth - open.clientWidth) / 2;
  }, [tab]);

  async function act(run: () => Promise<unknown>, done: string) {
    try {
      setError(null);
      await run();
      await refresh();
      toast(done);
      return true;
    } catch (e) {
      setError(failure(e));
      return false;
    }
  }
  const base = `/v1/spaces/${space.id}`;
  const rename = (e: FormEvent) => {
    e.preventDefault();
    void act(() => call('PATCH', base, { name }), m.toast_saved());
  };
  const invite = async (e: FormEvent) => {
    e.preventDefault();
    if (
      await act(
        () => call('POST', `${base}/invitations`, { email, role }),
        m.toast_invited({ email }),
      )
    )
      setEmail('');
  };
  async function leave() {
    if (await act(() => call('DELETE', `${base}/members/${viewer.id}`), m.toast_left()))
      await navigate({ to: '/' });
  }
  async function remove(e: FormEvent) {
    e.preventDefault();
    if (await act(() => call('DELETE', base, { confirm }), m.toast_space_deleted()))
      await navigate({ to: '/' });
  }

  return (
    <>
      <PageHead title={m.nav_settings()} sub={space.name} />
      <nav ref={tabs} className="vtabs settings-tabs" aria-label={m.nav_settings()}>
        {SETTINGS_TABS.map((t) => (
          <Link
            key={t}
            className={t === tab ? 'vt on' : 'vt'}
            to="/s/$space/settings"
            params={{ space: space.id }}
            search={{ tab: t }}
            aria-current={t === tab ? 'page' : undefined}
          >
            {TAB_NAME[t]()}
          </Link>
        ))}
      </nav>
      <div className="pb settings">
        {error ? (
          <p className="err" role="alert">
            {error}
          </p>
        ) : null}

        {tab === 'space' ? (
          <>
            <div className="sec-h">
              <h3>{m.settings_space()}</h3>
            </div>
            <section className="blk pad">
              {owner && shared ? (
                <form className="form row" onSubmit={rename}>
                  <label className="field">
                    <span>{m.space_name()}</span>
                    <input
                      className="finp"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={80}
                      required
                    />
                  </label>
                  <button className="btn sm" type="submit" disabled={name.trim() === space.name}>
                    {m.save()}
                  </button>
                </form>
              ) : (
                <p>
                  <b>{space.name}</b>{' '}
                  <span className="muted">
                    · {shared ? m.space_shared() : m.space_personal_explained()}
                  </span>
                </p>
              )}
              <p className="muted">
                {m.settings_your_role({ role: ROLE_NAME[space.role]() })} {ROLE_HINT[space.role]()}
              </p>
              {owner ? (
                <label className="field" style={{ marginTop: 14 }}>
                  <span>{m.capture_label()}</span>
                  <select
                    className="finp"
                    value={space.captureTypeId ?? ''}
                    onChange={(e) =>
                      void act(
                        () => call('PUT', `${base}/capture`, { type: e.target.value || null }),
                        m.toast_saved(),
                      )
                    }
                  >
                    <option value="">{m.capture_none()}</option>
                    <TypeOptions structure={structure} types={structure.types} />
                  </select>
                  <small className="muted">{m.capture_hint()}</small>
                </label>
              ) : (
                <p className="muted">
                  {capture ? m.capture_is({ name: capture.name }) : m.capture_none()}
                </p>
              )}
              {capture ? <Tidy routines={routines} name={capture.name} /> : null}
              <Habits />
            </section>

            {shared ? (
              <>
                <div className="sec-h">
                  <h3>{m.settings_members()}</h3>
                  <span className="n">{members.length}</span>
                </div>
                <section className="blk">
                  {members.map((member) => (
                    <div className="it" key={member.accountId}>
                      <span className="body">
                        <b>
                          {member.email}
                          {member.accountId === viewer.id ? ` (${m.who_you()})` : ''}
                        </b>
                        <small>
                          {m.member_since({ date: formatDate(member.joinedAt.slice(0, 10)) })}
                        </small>
                      </span>
                      {owner && member.accountId !== viewer.id ? (
                        <span className="end acts">
                          <select
                            className="finp sm"
                            aria-label={m.member_role_for({ email: member.email })}
                            value={member.role}
                            onChange={(e) =>
                              act(
                                () =>
                                  call('PUT', `${base}/members/${member.accountId}`, {
                                    role: e.target.value,
                                  }),
                                m.toast_saved(),
                              )
                            }
                          >
                            {(['read', 'propose', 'edit', 'owner'] as const).map((r) => (
                              <option key={r} value={r}>
                                {ROLE_NAME[r]()}
                              </option>
                            ))}
                          </select>
                          <button
                            className="iconbtn"
                            type="button"
                            aria-label={m.member_remove({ email: member.email })}
                            title={m.member_remove({ email: member.email })}
                            onClick={() =>
                              act(
                                () => call('DELETE', `${base}/members/${member.accountId}`),
                                m.toast_removed(),
                              )
                            }
                          >
                            <Icon name="i-x" />
                          </button>
                        </span>
                      ) : (
                        <span className="end chip">{ROLE_NAME[member.role]()}</span>
                      )}
                    </div>
                  ))}
                </section>
              </>
            ) : null}

            {owner && shared ? (
              <>
                <div className="sec-h">
                  <h3>{m.settings_invite()}</h3>
                </div>
                <section className="blk pad">
                  <form className="form" onSubmit={invite}>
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
                      {ROLE_HINT[role]()} {m.invite_mail_hint()}
                    </p>
                    <div className="acts">
                      <button className="btn sm pri" type="submit">
                        {m.invite_send()}
                      </button>
                    </div>
                  </form>
                  {invitations.length ? (
                    <>
                      <div className="sh-sec">{m.invite_pending()}</div>
                      {invitations.map((inv) => (
                        <div className="it" key={inv.id}>
                          <span className="body">
                            <b>{inv.email}</b>
                            <small>
                              {ROLE_NAME[inv.role]()} ·{' '}
                              {m.invite_until({ date: formatDate(inv.expiresAt.slice(0, 10)) })}
                            </small>
                          </span>
                          <button
                            className="btn sm ghost end"
                            type="button"
                            onClick={() =>
                              act(
                                () => call('DELETE', `${base}/invitations/${inv.id}`),
                                m.toast_invite_cancelled(),
                              )
                            }
                          >
                            {m.invite_cancel()}
                          </button>
                        </div>
                      ))}
                    </>
                  ) : null}
                </section>
              </>
            ) : null}
          </>
        ) : null}

        {tab === 'account' ? <AccountSettings part="account" /> : null}
        {tab === 'plan' ? (
          <OnDevice>
            <PlanSection {...(paid ? { paid } : {})} />
          </OnDevice>
        ) : null}
        {tab === 'data' ? (
          <>
            <AccountSettings part="data" />
            <DriveCopy routines={routines} />
          </>
        ) : null}
        {tab === 'access' ? <AccessSection accesses={accesses} url={url} /> : null}
        {tab === 'routines' ? <RoutinesSection routines={routines} members={members} /> : null}
        {tab === 'services' ? (
          <>
            <div className="sec-h">
              <h3>{m.services_title()}</h3>
            </div>
            <section className="blk">
              <MessengerSection />
              <DriveSection />
              <CalendarSection />
            </section>
            <ToolsSection />
          </>
        ) : null}

        {tab === 'space' && shared ? (
          <>
            <div className="sec-h">
              <h3>{m.settings_danger()}</h3>
            </div>
            <section className="blk pad">
              <p className="muted">{m.leave_lead()}</p>
              <button className="btn sm ghost danger" type="button" onClick={leave}>
                {m.leave_space()}
              </button>
              {owner ? (
                <form className="form" onSubmit={remove} style={{ marginTop: 18 }}>
                  <label className="field">
                    <span>{m.delete_space_label({ name: space.name })}</span>
                    <input
                      className="finp"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                  <button
                    className="btn sm danger"
                    type="submit"
                    disabled={confirm.trim() !== space.name.trim()}
                  >
                    {m.delete_space()}
                  </button>
                </form>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </>
  );
}

/** Where the person's originals go: their own Drive, connected once (spec 008). */
function DriveSection() {
  const { toast } = useConsole();
  const drive = useDrive();
  const [gone, setGone] = useState(false);
  const connected = drive?.connected && !gone;
  const [sure, setSure] = useState(false);
  const [folder, setFolder] = useState<string | null>();
  const linked = connected && drive?.store === 'drive';
  useEffect(() => {
    if (linked)
      void call<{ url: string | null }>('GET', '/v1/me/drive/folder').then(
        (r) => setFolder(r.url),
        () => undefined,
      );
  }, [linked]);
  async function disconnect() {
    setSure(false);
    try {
      await call('DELETE', '/v1/me/drive');
      setGone(true);
      toast(m.drive_disconnected());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  if (!drive) return null;
  return (
    <div className="crow">
      <span className="lg">
        <Icon name={BRANDS.drive!.icon} />
      </span>
      <div className="body">
        <div className="ttl">
          <b>{BRANDS.drive!.name}</b>
          {drive.store === 'drive' ? (
            <span className={connected ? 'state ok' : 'state'}>
              <i />
              {connected ? m.drive_state_ok() : m.messenger_not_linked()}
            </span>
          ) : null}
        </div>
        {drive.store === 'local' ? (
          <p>{m.drive_local()}</p>
        ) : drive.store === 'none' ? (
          <p>{m.files_drive_unavailable()}</p>
        ) : connected ? (
          <>
            <p>
              {m.drive_connected_as()} <b>{drive.email}</b>
            </p>
            <p>{m.drive_scope()}</p>
            {folder === undefined ? null : folder ? (
              <a className="btn sm cal-more" href={folder} target="_blank" rel="noreferrer">
                <Icon name={BRANDS.drive!.icon} />
                {m.drive_open_folder()}
              </a>
            ) : (
              <p>{m.drive_no_folder()}</p>
            )}
          </>
        ) : (
          <>
            <p>{m.drive_lead()}</p>
            <p>{m.drive_scope()}</p>
          </>
        )}
      </div>
      {drive.store === 'drive' ? (
        <div className="crow-acts">
          {connected ? (
            <button className="btn sm ghost" type="button" onClick={() => setSure(true)}>
              {m.drive_disconnect()}
            </button>
          ) : (
            <button
              className="btn sm pri"
              type="button"
              onClick={() =>
                void connectDrive().catch((e: unknown) => toast(failure(e), { refused: true }))
              }
            >
              {m.drive_connect()}
            </button>
          )}
        </div>
      ) : null}
      {sure ? (
        <Sure
          title={m.drive_sure()}
          stops={[m.drive_stops_new(), m.drive_stops_read(), m.drive_stops_copy()]}
          stays={[m.drive_stays_files(), m.drive_stays_cards(), m.drive_stays_calendar()]}
          action={m.drive_disconnect()}
          onYes={disconnect}
          onClose={() => setSure(false)}
        />
      ) : null}
    </div>
  );
}
