import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { doorText, signInTool, toolLogo, type OfferedTool, type Tool } from './tools.ts';
import * as m from '@/paraglide/messages.js';

export const TOOL_STATE: Record<Tool['state'], () => string> = {
  connected: m.tool_state_connected,
  sign_in: m.tool_state_sign_in,
  broken: m.tool_state_broken,
};
/** What a known service brings, by its preset. */
const ABOUT: Record<string, () => string> = {
  gmail: m.service_gmail,
  notion: m.service_notion,
  todoist: m.service_todoist,
  treg: m.service_treg,
};
export const aboutTool = (preset: string | null) => (preset && ABOUT[preset]?.()) || '';

/** Opens a sheet of the page: one tool's, or the one that adds any. */
export function useSheet() {
  const navigate = useNavigate();
  return (add: string) =>
    void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, add }) });
}

/** Adds a service, then sends the person to its own sign-in when it has one. */
export function useAddTool(back: () => string) {
  const { refresh, toast } = useConsole();
  const open = useSheet();
  const [busy, setBusy] = useState(false);
  async function add(input: Record<string, unknown>) {
    setBusy(true);
    try {
      const tool = await call<Tool>('POST', '/v1/me/tools', input);
      if (tool.state === 'sign_in' && !(await signInTool(tool.id, back()))) return;
      toast(
        tool.state === 'broken' ? doorText(tool.detail) : m.toast_tool_added({ name: tool.name }),
        tool.state === 'broken' ? { refused: true } : {},
      );
      await refresh();
      open(`tool:${tool.id}`);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return { add, busy };
}

/** A tool the person has: its state, what it may do, and the way to its settings. */
export function ToolRow({ tool, back }: Readonly<{ tool: Tool; back: () => string }>) {
  const { toast } = useConsole();
  const open = useSheet();
  const [busy, setBusy] = useState(false);
  const count = (right: string) => tool.actions.filter((a) => a.right === right).length;
  async function signIn() {
    setBusy(true);
    try {
      await signInTool(tool.id, back());
    } catch (error) {
      toast(failure(error), { refused: true });
      setBusy(false);
    }
  }
  return (
    <div className="crow">
      <span className="lg">
        <Icon name={toolLogo(tool.preset)} />
      </span>
      <div className="body">
        <div className="ttl">
          <b>{tool.name}</b>
          <span className={tool.state === 'connected' && !tool.paused ? 'state ok' : 'state'}>
            <i />
            {tool.paused ? m.tool_state_paused() : TOOL_STATE[tool.state]()}
          </span>
        </div>
        <p>
          {tool.state === 'broken'
            ? doorText(tool.detail)
            : tool.actions.length
              ? m.tool_counts({ yes: count('yes'), ask: count('ask'), no: count('no') })
              : aboutTool(tool.preset) || tool.address}
        </p>
      </div>
      <div className="crow-acts">
        <button className="btn sm" type="button" onClick={() => open(`tool:${tool.id}`)}>
          {m.tool_open()}
        </button>
        {tool.state === 'sign_in' ? (
          <button
            className="btn sm pri"
            type="button"
            disabled={busy}
            onClick={() => void signIn()}
          >
            {m.service_connect()}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** A known service, connected in one click, or with the person's key. */
export function OfferedRow({
  offer: o,
  back,
}: Readonly<{ offer: OfferedTool; back: () => string }>) {
  const { add, busy } = useAddTool(back);
  const [asks, setAsks] = useState(false);
  const [key, setKey] = useState('');
  const how = o.auth === 'key' ? m.tools_needs_key() : m.tools_needs_account();
  return (
    <div className="crow">
      <span className="lg">
        <Icon name={toolLogo(o.id)} />
      </span>
      <div className="body">
        <div className="ttl">
          <b>{o.name}</b>
        </div>
        <p>{o.ready ? [aboutTool(o.id), how].filter(Boolean).join(' ') : m.tools_not_ready()}</p>
        {asks ? (
          <form
            className="rem-row"
            onSubmit={(e) => {
              e.preventDefault();
              void add({ name: o.name, address: o.address, auth: 'key', key, preset: o.id });
            }}
          >
            <label className="field">
              <span>{m.tool_key()}</span>
              <input
                className="finp"
                type="password"
                autoComplete="off"
                required
                autoFocus
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <button className="btn sm pri" type="submit" disabled={busy}>
              {m.service_connect()}
            </button>
            <small className="muted">
              {m.tool_key_sealed()}{' '}
              {o.keyAt ? (
                <a href={o.keyAt} target="_blank" rel="noreferrer">
                  {m.tools_key_at()}
                </a>
              ) : null}
            </small>
          </form>
        ) : null}
      </div>
      {asks ? null : (
        <div className="crow-acts">
          <button
            className="btn sm pri"
            type="button"
            disabled={!o.ready || busy}
            onClick={() =>
              o.auth === 'key'
                ? setAsks(true)
                : void add({ name: o.name, address: o.address, auth: 'oauth', preset: o.id })
            }
          >
            {m.service_connect()}
          </button>
        </div>
      )}
    </div>
  );
}
