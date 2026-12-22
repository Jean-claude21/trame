import { useEffect, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, canApply, type Agent, type Right } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { SheetHead, useClose } from './EntrySheet.tsx';
import { formatMoment } from './routines.ts';
import { allHolders, HolderMark } from './holders.tsx';
import * as m from '@/paraglide/messages.js';

const RIGHTS: Right[] = ['none', 'read', 'propose', 'edit'];
const RIGHT_NAME: Record<Right, () => string> = {
  none: m.agent_right_none,
  read: m.assistant_access_read,
  propose: m.assistant_access_propose,
  edit: m.assistant_access_edit,
};

interface Assistant {
  id: string;
  name: string;
  access: Exclude<Right, 'none'>;
  rights: Record<string, Right>;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The sheet of an agent (mockup `agent:` sheet, spec 016): its rights app by app, its daily limit,
 * its wake address, its key (shown once), its routines and latest changes, pause and removal.
 * `assistant:<id>` opens the same rights for an AI of the chat, which fall back to its access.
 */
export function AgentSheet({ id }: Readonly<{ id: string }>) {
  const { space, structure, toast } = useConsole();
  const holders = allHolders(structure);
  const close = useClose();
  const router = useRouter();
  const isNew = id === 'agent';
  const assistantId = id.startsWith('assistant:') ? id.slice(10) : null;
  const agentId = id.startsWith('agent:') ? id.slice(6) : null;
  const [agent, setAgent] = useState<Agent | null>(null);
  const [assistant, setAssistant] = useState<Assistant | null>(null);
  const [name, setName] = useState('');
  const [rights, setRights] = useState<Record<string, Right>>({});
  const [limit, setLimit] = useState('100');
  const [wake, setWake] = useState('');
  const [key, setKey] = useState<{ name: string; key: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const editor = canApply(space.role);

  useEffect(() => {
    (async () => {
      if (agentId) {
        const { agents } = await call<{ agents: Agent[] }>('GET', `/v1/spaces/${space.id}/agents`);
        const found = agents.find((a) => a.id === agentId) ?? null;
        setAgent(found);
        if (found) {
          setRights(found.rights);
          setLimit(String(found.dailyLimit));
          setWake(found.wakeUrl ?? '');
        }
      }
      if (assistantId) {
        const { assistants } = await call<{ assistants: Assistant[] }>('GET', '/v1/assistants');
        const found = assistants.find((a) => a.id === assistantId) ?? null;
        setAssistant(found);
        if (found) setRights(found.rights);
      }
    })().catch((error: unknown) => toast(failure(error), { refused: true }));
  }, [id]);

  // An agent's app without a right sees nothing; an assistant's follows its general access.
  const fallback: Right = assistant ? assistant.access : 'none';
  const rightOf = (app: string) => rights[app] ?? fallback;
  const setRight = (app: string, right: Right) =>
    setRights((now) => {
      const next = { ...now };
      if (right === fallback && assistant) delete next[app];
      else next[app] = right;
      return next;
    });
  const values = {
    rights: Object.fromEntries(
      Object.entries(rights).filter(([holder]) => holders.some((h) => h.id === holder)),
    ),
    dailyLimit: Number(limit),
    wakeUrl: wake.trim() || null,
  };
  const limitOk = Number.isInteger(values.dailyLimit) && values.dailyLimit >= 1;
  const dirty = isNew
    ? name.trim().length > 0 && limitOk
    : assistant
      ? !same(rights, assistant.rights)
      : agent !== null &&
        limitOk &&
        (!same(values.rights, agent.rights) ||
          values.dailyLimit !== agent.dailyLimit ||
          values.wakeUrl !== agent.wakeUrl);

  async function save() {
    setBusy(true);
    try {
      if (isNew) {
        const made = await call<{ key: string }>('POST', `/v1/spaces/${space.id}/agents`, {
          name: name.trim(),
          ...values,
        });
        const { url } = await call<{ url: string }>('GET', '/v1/assistants');
        setKey({ name: name.trim(), key: made.key, url });
        toast(m.toast_agent_created());
      } else if (assistant) {
        await call('POST', `/v1/assistants/${assistant.id}`, { rights });
        setAssistant({ ...assistant, rights });
        toast(m.toast_saved());
      } else if (agent) {
        await call('POST', `/v1/spaces/${space.id}/agents/${agent.id}`, values);
        setAgent({ ...agent, ...values });
        toast(m.toast_agent_saved());
      }
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  async function rotate() {
    if (!agent) return;
    try {
      const made = await call<{ key: string }>(
        'POST',
        `/v1/spaces/${space.id}/agents/${agent.id}/key`,
      );
      const { url } = await call<{ url: string }>('GET', '/v1/assistants');
      setKey({ name: agent.name, key: made.key, url });
      toast(m.agent_key_new_done());
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function revoke() {
    if (!agent) return;
    try {
      await call('POST', `/v1/spaces/${space.id}/agents/${agent.id}/revoke`);
      toast(m.agent_revoked({ name: agent.name }));
      await router.invalidate();
      close();
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function copy(text: string, done: string) {
    await navigator.clipboard.writeText(text).catch(() => null);
    toast(done);
  }

  if (key)
    return (
      <aside className="sheet on" aria-label={m.agent_key_title()}>
        <SheetHead title={m.agent_key_title()} />
        <div className="sh-b">
          <p>{m.agent_key_once({ name: key.name })}</p>
          <div className="copy keybox">
            <span>{key.key}</span>
            <button
              className="iconbtn"
              type="button"
              aria-label={m.agent_key_copy()}
              onClick={() => void copy(key.key, m.agent_key_copied())}
            >
              <Icon name="i-copy" />
            </button>
          </div>
          <div className="sh-sec">{m.agent_mcp_url()}</div>
          <div className="copy">
            <span>{key.url}</span>
            <button
              className="iconbtn"
              type="button"
              aria-label={m.assistant_copy()}
              onClick={() => void copy(key.url, m.assistant_copied())}
            >
              <Icon name="i-copy" />
            </button>
          </div>
          <p className="muted fnote">{m.agent_key_use()}</p>
          <div className="acts" style={{ marginTop: 18 }}>
            <button className="btn pri" type="button" onClick={close}>
              {m.close()}
            </button>
          </div>
        </div>
      </aside>
    );

  const title = isNew ? m.agent_new_title() : (agent?.name ?? assistant?.name ?? '');
  if (!isNew && !agent && !assistant)
    return (
      <aside className="sheet on" aria-label={title}>
        <SheetHead title={title} />
      </aside>
    );

  const canSet = assistant ? true : editor;
  return (
    <aside className="sheet on" aria-label={title}>
      <SheetHead title={title} />
      <div className="sh-b">
        {isNew ? (
          <label className="field">
            <span>{m.agent_name()}</span>
            <input
              className="finp"
              maxLength={60}
              value={name}
              placeholder={m.agent_name_placeholder()}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        ) : null}
        {assistant ? null : (
          <p className="scope">
            <Icon name="i-users" />
            {m.agent_scope({ space: space.name })}
          </p>
        )}
        <div className="sh-sec">{m.agent_rights_title()}</div>
        <div className="rights">
          {holders.map((holder) => (
            <div className="rrow" key={holder.id}>
              <span>
                <HolderMark holder={holder} /> {holder.name}
              </span>
              <div className="seg rseg" role="group" aria-label={holder.name}>
                {RIGHTS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={rightOf(holder.id) === r ? 'on' : ''}
                    aria-pressed={rightOf(holder.id) === r}
                    disabled={!canSet}
                    onClick={() => setRight(holder.id, r)}
                  >
                    {RIGHT_NAME[r]()}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="muted fnote">
          {assistant ? m.assistant_rights_explained() : m.agent_rights_explained()}
        </p>
        {assistant ? null : (
          <>
            <label className="field" style={{ marginTop: 14 }}>
              <span>{m.agent_limit()}</span>
              <input
                className="finp"
                inputMode="numeric"
                value={limit}
                disabled={!editor}
                onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))}
                style={{ maxWidth: 120 }}
              />
            </label>
            <label className="field">
              <span>{m.agent_wake()}</span>
              <input
                className="finp"
                type="url"
                value={wake}
                disabled={!editor}
                placeholder={m.agent_wake_placeholder()}
                onChange={(e) => setWake(e.target.value)}
              />
              <small className="muted">{m.agent_wake_hint()}</small>
            </label>
          </>
        )}
        {agent ? (
          <>
            <div className="sh-sec">{m.agent_key()}</div>
            <div className="copy keybox">
              <span>{m.agent_key_hidden({ tail: agent.keyTail })}</span>
              {editor ? (
                <button className="btn sm" type="button" onClick={() => void rotate()}>
                  {m.agent_key_new()}
                </button>
              ) : null}
            </div>
            <div className="sh-sec">{m.agent_routines()}</div>
            {agent.routines.length ? (
              agent.routines.map((r) => (
                <p className="rline" key={r.id}>
                  <Icon name="i-repeat" />
                  <span>{r.text}</span>
                </p>
              ))
            ) : (
              <p className="muted fnote">{m.agent_no_routines()}</p>
            )}
            <div className="sh-sec">{m.agent_recent()}</div>
            {agent.recent.length ? (
              <div className="hist">
                {agent.recent.map((c) => (
                  <div key={c.id}>
                    <b>{formatMoment(c.createdAt)}</b> {c.said || ''}
                    <small>
                      {m.agent_recent_line({
                        count: c.ops,
                        state:
                          c.state === 'proposed'
                            ? m.state_proposed()
                            : c.state === 'applied'
                              ? m.state_applied()
                              : c.state === 'refused'
                                ? m.state_refused()
                                : m.state_undone(),
                      })}
                    </small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted fnote">{m.agent_nothing_recent()}</p>
            )}
          </>
        ) : null}
        {canSet ? (
          <div className="acts" style={{ marginTop: 18 }}>
            <button
              className="btn pri"
              type="button"
              disabled={!dirty || busy}
              onClick={() => void save()}
            >
              {isNew ? m.agent_create() : dirty ? m.agent_save() : m.agent_no_change()}
            </button>
            {agent ? (
              <button className="btn ghost danger" type="button" onClick={() => void revoke()}>
                {m.agent_revoke()}
              </button>
            ) : null}
          </div>
        ) : (
          <p className="muted fnote">{m.agent_read_only_hint()}</p>
        )}
      </div>
    </aside>
  );
}
