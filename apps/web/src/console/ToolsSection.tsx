import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { failure, useConsole } from './context.tsx';
import { doorText, signInTool, toolLogo, useTools, type Tool } from './tools.ts';
import * as m from '@/paraglide/messages.js';

export const TOOL_STATE: Record<Tool['state'], () => string> = {
  connected: m.tool_state_connected,
  sign_in: m.tool_state_sign_in,
  broken: m.tool_state_broken,
};

/** Settings › Services › Tools (spec 048): what is connected, its state, and the way to add one. */
export function ToolsSection() {
  const { revision, toast } = useConsole();
  const navigate = useNavigate();
  const list = useTools(revision);
  const [busy, setBusy] = useState<string | null>(null);
  const open = (add: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, add }),
    });
  async function signIn(tool: Tool) {
    setBusy(tool.id);
    try {
      await signInTool(tool.id, `${location.pathname}?tab=services`);
    } catch (error) {
      toast(failure(error), { refused: true });
      setBusy(null);
    }
  }
  if (!list) return null;
  const count = (tool: Tool, right: string) => tool.actions.filter((a) => a.right === right).length;
  return (
    <>
      <div className="sec-h">
        <h3>{m.tools_title()}</h3>
        <span className="n">{list.tools.length}</span>
      </div>
      <p className="muted fnote">{list.available ? m.tools_lead() : m.tools_unavailable()}</p>
      {list.tools.length ? (
        <section className="blk">
          {list.tools.map((tool) => (
            <div className="crow" key={tool.id}>
              <span className="lg">
                <Icon name={toolLogo(tool.preset)} />
              </span>
              <div className="body">
                <div className="ttl">
                  <b>{tool.name}</b>
                  <span
                    className={tool.state === 'connected' && !tool.paused ? 'state ok' : 'state'}
                  >
                    <i />
                    {tool.paused ? m.tool_state_paused() : TOOL_STATE[tool.state]()}
                  </span>
                </div>
                <p>
                  {tool.state === 'broken'
                    ? doorText(tool.detail)
                    : tool.actions.length
                      ? m.tool_counts({
                          yes: count(tool, 'yes'),
                          ask: count(tool, 'ask'),
                          no: count(tool, 'no'),
                        })
                      : tool.address}
                </p>
              </div>
              <div className="crow-acts">
                {tool.state === 'sign_in' ? (
                  <button
                    className="btn sm pri"
                    type="button"
                    disabled={busy === tool.id}
                    onClick={() => void signIn(tool)}
                  >
                    {m.tool_sign_in()}
                  </button>
                ) : null}
                <button className="btn sm" type="button" onClick={() => open(`tool:${tool.id}`)}>
                  {m.tool_open()}
                </button>
              </div>
            </div>
          ))}
        </section>
      ) : null}
      {list.available ? (
        <button
          className="btn sm"
          type="button"
          style={{ alignSelf: 'flex-start', marginTop: 10 }}
          onClick={() => open('tool')}
        >
          <Icon name="i-plus" />
          {m.tools_add()}
        </button>
      ) : null}
    </>
  );
}
