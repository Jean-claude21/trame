import { useEffect, useState } from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { assistantLogo, BRANDS, Icon } from '@trame/design';
import { call, canApply, type Agent } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { formatDate } from './format.ts';
import { allHolders } from './holders.tsx';
import * as m from '@/paraglide/messages.js';

type Access = 'edit' | 'propose' | 'read';
interface Assistant {
  id: string;
  name: string;
  connectedAt: string;
  lastUsedAt: string | null;
  access: Access;
  rights: Record<string, string>;
  paused: boolean;
}

const ACCESSES: Access[] = ['edit', 'propose', 'read'];
const ACCESS_NAME: Record<Access, () => string> = {
  edit: m.assistant_access_edit,
  propose: m.assistant_access_propose,
  read: m.assistant_access_read,
};
const ACCESS_SUMMARY: Record<Access, () => string> = {
  edit: m.assistant_summary_edit,
  propose: m.assistant_summary_propose,
  read: m.assistant_summary_read,
};

/**
 * Settings › AIs and agents (mockup `agents`): connected assistants, the agents of the space with
 * their limited key (spec 016), the address to paste.
 */
export function AssistantsSection({ agents }: Readonly<{ agents: Agent[] }>) {
  const { toast, space, structure } = useConsole();
  const navigate = useNavigate();
  const router = useRouter();
  const editor = canApply(space.role);
  const open = (add: string) =>
    void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, add }) });
  const appCount = (rights: Record<string, string>) =>
    Object.entries(rights).filter(
      ([holder, r]) => r !== 'none' && allHolders(structure).some((h) => h.id === holder),
    ).length;
  async function pauseAgent(a: Agent) {
    try {
      const done = await call<{ change: string }>('POST', `/v1/spaces/${space.id}/agents/${a.id}`, {
        paused: !a.paused,
      });
      toast(a.paused ? m.toast_agent_resumed() : m.toast_agent_paused(), { undo: done.change });
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }

  const [list, setList] = useState<Assistant[] | null>(null);
  const [url, setUrl] = useState('');

  async function load() {
    const r = await call<{ assistants: Assistant[]; url: string }>('GET', '/v1/assistants');
    setList(r.assistants);
    setUrl(r.url);
  }
  useEffect(() => {
    load().catch((error: unknown) => toast(failure(error), { refused: true }));
  }, []);

  async function change(a: Assistant, body: { access?: Access; paused?: boolean }) {
    try {
      await call('POST', `/v1/assistants/${a.id}`, body);
      await load();
      toast(m.toast_saved());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function disconnect(a: Assistant) {
    try {
      await call('POST', `/v1/assistants/${a.id}/revoke`, {});
      await load();
      toast(m.assistant_disconnected({ name: a.name }));
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(url).catch(() => null);
    toast(m.assistant_copied());
  }

  if (!list) return null;
  return (
    <>
      <div className="sec-h">
        <h3>{m.assistants_title()}</h3>
      </div>
      <section className="blk">
        {list.map((a) => (
          <div className="crow" key={a.id}>
            <span className="lg">
              <Icon name={assistantLogo(a.name)} />
            </span>
            <div className="body">
              <div className="ttl">
                <b>{a.name}</b>
                <span className={`state${a.paused ? '' : ' ok'}`}>
                  <i />
                  {a.paused ? m.assistant_paused() : m.assistant_connected()}
                </span>
              </div>
              <p>
                {ACCESS_SUMMARY[a.access]()}
                {Object.keys(a.rights).length
                  ? ` (${m.agent_apps_set({ count: Object.keys(a.rights).length })})`
                  : ''}{' '}
                ·{' '}
                {a.lastUsedAt
                  ? m.assistant_used({ date: formatDate(a.lastUsedAt.slice(0, 10)) })
                  : m.assistant_since({ date: formatDate(a.connectedAt.slice(0, 10)) })}
              </p>
              <div className="seg rseg" role="group" aria-label={m.assistant_access_label()}>
                {ACCESSES.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={a.access === k ? 'on' : ''}
                    aria-pressed={a.access === k}
                    onClick={() => a.access !== k && void change(a, { access: k })}
                  >
                    {ACCESS_NAME[k]()}
                  </button>
                ))}
              </div>
            </div>
            <div className="crow-acts">
              <button className="btn sm" type="button" onClick={() => open(`assistant:${a.id}`)}>
                {m.assistant_rights_open()}
              </button>
              <button
                className={`sw${a.paused ? ' off' : ''}`}
                type="button"
                role="switch"
                aria-checked={!a.paused}
                aria-label={m.assistant_pause_label({ name: a.name })}
                onClick={() => void change(a, { paused: !a.paused })}
              />
              <button className="btn sm ghost" type="button" onClick={() => void disconnect(a)}>
                {m.assistant_disconnect()}
              </button>
            </div>
          </div>
        ))}
        <div className="crow">
          <span className="lg">
            <Icon name={BRANDS.claude!.icon} />
          </span>
          <div className="body">
            <div className="ttl">
              <b>{list.length ? m.assistant_add_another() : m.assistant_add()}</b>
              <Icon name={BRANDS.chatgpt!.icon} />
            </div>
            <div className="steps">
              <div>{m.assistant_step_copy()}</div>
              <div>{m.assistant_step_paste()}</div>
              <div>{m.assistant_step_accept()}</div>
            </div>
            <div className="copy">
              <span>{url}</span>
              <button
                className="iconbtn"
                type="button"
                aria-label={m.assistant_copy()}
                onClick={() => void copy()}
              >
                <Icon name="i-copy" />
              </button>
            </div>
          </div>
        </div>
      </section>
      <p className="muted fnote">{m.assistants_rule()}</p>

      <div className="sec-h">
        <h3>{m.agents_title()}</h3>
        <span className="n">{agents.length}</span>
      </div>
      <p className="muted fnote">{m.agents_lead()}</p>
      <section className="blk">
        {agents.length ? null : <p className="empty">{m.agents_none()}</p>}
        {agents.map((a) => (
          <div className="crow" key={a.id}>
            <span className="lg">
              <Icon name="i-bot" />
            </span>
            <div className="body">
              <div className="ttl">
                <b>{a.name}</b>
                <span className={`state${a.paused ? '' : ' ok'}`}>
                  <i />
                  {a.paused ? m.assistant_paused() : m.agent_state_key()}
                </span>
              </div>
              <p>
                {appCount(a.rights)
                  ? m.agent_apps_set({ count: appCount(a.rights) })
                  : m.agent_summary_none()}{' '}
                · {m.agent_used_today({ used: a.usedToday, limit: a.dailyLimit })}
              </p>
            </div>
            <div className="crow-acts">
              <button className="btn sm" type="button" onClick={() => open(`agent:${a.id}`)}>
                {m.agent_settings()}
              </button>
              {editor ? (
                <button
                  className={`sw${a.paused ? ' off' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={!a.paused}
                  aria-label={m.agent_pause_label({ name: a.name })}
                  onClick={() => void pauseAgent(a)}
                />
              ) : null}
            </div>
          </div>
        ))}
      </section>
      {editor ? (
        <button className="btn sm add-agent" type="button" onClick={() => open('agent')}>
          <Icon name="i-plus" />
          {m.agents_give()}
        </button>
      ) : null}
    </>
  );
}
