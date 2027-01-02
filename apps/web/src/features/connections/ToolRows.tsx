import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { BRANDS, Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import {
  signInTool,
  signsAgain,
  addressShown,
  toolLogo,
  toolName,
  troubleOf,
  type OfferedTool,
  type Tool,
} from '@/shared/data/tools.ts';
import { isHouse } from '@/shared/words/credit.ts';
import * as m from '@/paraglide/messages.js';

export const TOOL_STATE: Record<Tool['state'], () => string> = {
  connected: m.tool_state_connected,
  sign_in: m.tool_state_sign_in,
  broken: m.tool_state_broken,
};
/** What a known service brings, by its preset. */
const ABOUT: Record<string, () => string> = {
  gmail: m.service_gmail,
  gcontacts: m.service_gcontacts,
  gfiles: m.service_gfiles,
  gdocs: m.service_gdocs,
  gsheets: m.service_gsheets,
  gtasks: m.service_gtasks,
  notion: m.service_notion,
  todoist: m.service_todoist,
  treg: m.service_treg,
  trame: m.service_trame,
};
export const aboutTool = (preset: string | null) => (preset && ABOUT[preset]?.()) || '';

/** Opens a sheet of the page: one tool's, or the one that adds any. */
export function useSheet() {
  const navigate = useNavigate();
  return (add: string) =>
    void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, add }) });
}

/** Adds a service, then sends the person to its own sign-in when it has one. */
export function useAddTool(back: () => string, added?: () => void) {
  const { refresh, toast } = useConsole();
  const open = useSheet();
  const [busy, setBusy] = useState(false);
  async function add(input: Record<string, unknown>) {
    setBusy(true);
    try {
      const tool = await call<Tool>('POST', '/v1/me/tools', input);
      if (tool.state === 'sign_in' && !(await signInTool(tool.id, back()))) return;
      if (added && tool.state === 'connected') return added();
      toast(
        tool.state === 'broken' ? troubleOf(tool) : m.toast_tool_added({ name: tool.name }),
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
export function ToolRow({
  tool,
  account,
  back,
}: Readonly<{ tool: Tool; account?: string | undefined; back: () => string }>) {
  const { toast, refresh } = useConsole();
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
  async function again() {
    setBusy(true);
    try {
      await call('POST', `/v1/me/tools/${tool.id}/refresh`);
      await refresh();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="crow">
      <span className="lg">
        <Icon name={toolLogo(tool.preset, tool.address)} />
      </span>
      <div className="body">
        <div className="ttl">
          <b>{toolName(tool)}</b>
          <span className={tool.state === 'connected' && !tool.paused ? 'state ok' : 'state'}>
            <i />
            {tool.paused ? m.tool_state_paused() : TOOL_STATE[tool.state]()}
          </span>
        </div>
        <p>
          {tool.state === 'broken'
            ? troubleOf(tool, account)
            : tool.actions.length && !isHouse(tool)
              ? m.tool_counts({ yes: count('yes'), ask: count('ask'), no: count('no') })
              : aboutTool(tool.preset) || addressShown(tool)}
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
        ) : tool.state === 'broken' && !tool.paused ? (
          <button
            className="btn sm pri"
            type="button"
            disabled={busy}
            aria-busy={busy}
            onClick={() => void (signsAgain(tool) ? signIn() : again())}
          >
            {signsAgain(tool) ? m.service_sign_again() : m.service_again()}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The services of one account that are not open yet (spec 084): the person ticks those they want and
 * signs in once for all of them.
 */
export function AccountRow({
  account,
  offers,
  back,
}: Readonly<{ account: string; offers: OfferedTool[]; back: () => string }>) {
  const { toast, refresh } = useConsole();
  const [left, setLeft] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { name, icon } = BRANDS[account] ?? { name: account, icon: 'i-plug' as const };
  const ready = offers.every((o) => o.ready);
  const chosen = offers.filter((o) => !left.includes(o.id)).map((o) => o.id);
  async function connect() {
    setBusy(true);
    try {
      const { url } = await call<{ url: string | null }>('POST', '/v1/me/tools/together', {
        presets: chosen,
        back: back(),
      });
      if (url) return location.assign(url);
      await refresh();
    } catch (error) {
      toast(failure(error), { refused: true });
    }
    setBusy(false);
  }
  return (
    <div className="crow acc-row">
      <span className="lg">
        <Icon name={icon} />
      </span>
      <div className="body">
        <div className="ttl">
          <b>{name}</b>
        </div>
        <p>{ready ? m.account_lead() : m.tools_not_ready()}</p>
        {ready ? (
          <div className="acc-list" role="group" aria-label={m.account_choose({ name })}>
            {offers.map((o) => (
              <label className="check" key={o.id}>
                <input
                  type="checkbox"
                  checked={!left.includes(o.id)}
                  onChange={() =>
                    setLeft((l) => (l.includes(o.id) ? l.filter((i) => i !== o.id) : [...l, o.id]))
                  }
                />
                <Icon name={toolLogo(o.id)} />
                <span>
                  {o.name}
                  <small>{aboutTool(o.id)}</small>
                </span>
              </label>
            ))}
          </div>
        ) : null}
      </div>
      <div className="crow-acts">
        <button
          className="btn sm pri"
          type="button"
          disabled={!ready || busy || !chosen.length}
          aria-busy={busy}
          onClick={() => void connect()}
        >
          {m.service_connect()}
        </button>
      </div>
    </div>
  );
}

/** A known service, connected in one click, or with the person's key. */
export function OfferedRow({
  offer: o,
  back,
  added,
}: Readonly<{
  offer: OfferedTool;
  back: () => string;
  /** What follows once it is there, instead of opening its sheet. */
  added?: () => void;
}>) {
  const { add, busy } = useAddTool(back, added);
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
