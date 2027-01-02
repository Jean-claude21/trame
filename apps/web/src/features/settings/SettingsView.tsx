import { MemberFace } from '@/shared/ui/Face.tsx';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { Invitation, Member } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { formatDate } from '@/shared/words/format.ts';
import { SettingsHome } from './SettingsHome.tsx';
import { ROLE_HINT, ROLE_NAME } from '@/shared/words/roles.ts';
import { AccountsSection } from './AccountsSection.tsx';
import { AccountSettings } from './AccountSettings.tsx';
import { type Access, AccessSection, ServicesSection } from '@/features/connections/index.ts';

import { RoutinesSection } from '@/features/routines/index.ts';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { PlanSection } from './PlanSection.tsx';
import { InviteForm, PendingInvitation, SharesSection } from '@/features/shares/index.ts';
import { DriveCopy } from '@/features/files/index.ts';
import { Habits } from './Habits.tsx';
import { Meanings } from './Meanings.tsx';
import { Tidy } from './Tidy.tsx';
import { CallSettings } from '@/features/talk/index.ts';
import { OwnAiSection } from './OwnAiSection.tsx';
import { FollowsSection } from '@/features/follows/index.ts';

import { groupName, groupOf, SETTINGS_GROUPS, TAB_NAME, type SettingsTab } from './settingsTabs.ts';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';

import * as m from '@/paraglide/messages.js';

/** Settings of the space and of the account; members, roles and invitations (spec 003). */
export function SettingsView({
  tab: asked,
  paid,
  members,
  invitations,
  routines,
  accesses,
  url,
}: Readonly<{
  /** None asked: the overview. */
  tab?: SettingsTab | undefined;
  /** Back from the store: the offer paid there. */
  paid?: string | undefined;
  members: Member[];
  invitations: Invitation[];
  routines: Routine[];
  accesses: Access[];
  url: string;
}>) {
  const tab = asked ?? 'space';
  const { viewer, space, structure, refresh, toast } = useConsole();
  const capture = structure.types.find((t) => t.id === space.captureTypeId);
  const navigate = useNavigate();
  const owner = space.role === 'owner';
  const shared = space.kind === 'shared';
  const [name, setName] = useState(space.name);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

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
  if (!asked) return <SettingsHome accesses={accesses} routines={routines} />;
  const group = groupOf(tab);
  const base = `/v1/spaces/${space.id}`;
  const rename = (e: FormEvent) => {
    e.preventDefault();
    void act(() => call('PATCH', base, { name }), m.toast_saved());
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
      <div className="ph set-ph">
        <div>
          <Link className="set-back" to="/s/$space/settings" params={{ space: space.id }}>
            <Icon name="i-back" />
            {m.settings_back()}
          </Link>
          <h1>{groupName(group, space.name)}</h1>
        </div>
      </div>
      {SETTINGS_GROUPS[group].length > 1 ? (
        <nav className="seg set-tabs" aria-label={groupName(group, space.name)}>
          {SETTINGS_GROUPS[group].map((t) => (
            <Link
              key={t}
              className={t === tab ? 'on' : ''}
              to="/s/$space/settings"
              params={{ space: space.id }}
              search={{ tab: t }}
              aria-current={t === tab ? 'page' : undefined}
            >
              {TAB_NAME[t]()}
            </Link>
          ))}
        </nav>
      ) : null}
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
                      <MemberFace id={member.accountId} email={member.email} />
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

            {owner ? <SharesSection /> : null}

            {owner && shared ? (
              <>
                <div className="sec-h">
                  <h3>{m.settings_invite()}</h3>
                </div>
                <section className="blk pad">
                  <InviteForm space={space} onInvited={() => void refresh()} />
                  {invitations.length ? (
                    <>
                      <div className="sh-sec">{m.invite_pending()}</div>
                      {invitations.map((inv) => (
                        <PendingInvitation
                          key={inv.id}
                          space={space.id}
                          invitation={inv}
                          onCancel={() =>
                            void act(
                              () => call('DELETE', `${base}/invitations/${inv.id}`),
                              m.toast_invite_cancelled(),
                            )
                          }
                        />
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
        {tab === 'accounts' ? <AccountsSection /> : null}
        {tab === 'services' ? (
          <>
            <ServicesSection />
            <FollowsSection />
          </>
        ) : null}
        {tab === 'my-ai' ? (
          <>
            <Meanings />
            <CallSettings />
            <OwnAiSection />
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
