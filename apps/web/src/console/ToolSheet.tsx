import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { SheetHead, useClose } from './EntrySheet.tsx';
import { formatTime } from './format.ts';
import {
  CALL_STATE,
  CALL_VIA,
  doorText,
  inputLines,
  signInTool,
  toolLogo,
  useTools,
  type OfferedTool,
  type Tool,
  type ToolAction,
  type ToolCall,
  type ToolRight,
} from './tools.ts';
import { TOOL_STATE } from './ToolsSection.tsx';
import * as m from '@/paraglide/messages.js';

const RIGHTS: { right: ToolRight; name: () => string }[] = [
  { right: 'yes', name: m.tool_right_yes },
  { right: 'ask', name: m.tool_right_ask },
  { right: 'no', name: m.tool_right_no },
];
const backHere = () => `${location.pathname}?tab=services`;

/** « Relier un outil » (spec 048): the known ones in one click, then any other by its address. */
export function AddToolSheet() {
  const { refresh, toast } = useConsole();
  const navigate = useNavigate();
  const list = useTools();
  const [offer, setOffer] = useState<OfferedTool | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [kind, setKind] = useState<'mcp' | 'api'>('mcp');
  const [auth, setAuth] = useState<Tool['auth']>('oauth');
  const [key, setKey] = useState('');
  const [header, setHeader] = useState('');
  const [busy, setBusy] = useState(false);

  async function add(input: Record<string, unknown>) {
    setBusy(true);
    try {
      const tool = await call<Tool>('POST', '/v1/me/tools', input);
      if (tool.state === 'sign_in' && !(await signInTool(tool.id, backHere()))) return;
      toast(
        tool.state === 'broken' ? doorText(tool.detail) : m.toast_tool_added({ name: tool.name }),
        tool.state === 'broken' ? { refused: true } : {},
      );
      await refresh();
      void navigate({
        to: '.',
        search: (prev: Record<string, unknown>) => ({ ...prev, add: `tool:${tool.id}` }),
      });
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const taken = new Set(list?.tools.map((t) => t.preset));

  return (
    <aside className="sheet on" aria-label={m.tools_add()}>
      <SheetHead title={m.tools_add()} />
      <div className="sh-b">
        <p className="muted">{m.tools_add_lead()}</p>
        <section className="blk" style={{ marginTop: 14 }}>
          {(list?.offered ?? [])
            .filter((o) => !taken.has(o.id))
            .map((o) => (
              <div className="crow" key={o.id}>
                <span className="lg">
                  <Icon name={toolLogo(o.id)} />
                </span>
                <div className="body">
                  <div className="ttl">
                    <b>{o.name}</b>
                  </div>
                  <p>
                    {!o.ready
                      ? m.tools_not_ready()
                      : o.auth === 'key'
                        ? m.tools_needs_key()
                        : m.tools_needs_account()}
                  </p>
                  {offer?.id === o.id ? (
                    <form
                      className="rem-row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void add({
                          name: o.name,
                          address: o.address,
                          auth: 'key',
                          key,
                          preset: o.id,
                        });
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
                        {m.tools_connect()}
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
                {offer?.id === o.id ? null : (
                  <div className="crow-acts">
                    <button
                      className="btn sm"
                      type="button"
                      disabled={!o.ready || busy}
                      onClick={() =>
                        o.auth === 'key'
                          ? setOffer(o)
                          : void add({
                              name: o.name,
                              address: o.address,
                              auth: 'oauth',
                              preset: o.id,
                            })
                      }
                    >
                      {m.tools_connect()}
                    </button>
                  </div>
                )}
              </div>
            ))}
        </section>
        <div className="sh-sec">{m.tools_other()}</div>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void add({
              name,
              address,
              kind,
              auth: kind === 'api' && auth === 'oauth' ? 'none' : auth,
              ...(auth === 'key' ? { key, ...(header ? { header } : {}) } : {}),
            });
          }}
        >
          <label className="field">
            <span>{m.tool_name()}</span>
            <input
              className="finp"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{m.tool_address()}</span>
            <input
              className="finp"
              type="url"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <small className="muted">{m.tool_address_hint()}</small>
          </label>
          <label className="field">
            <span>{m.tool_kind()}</span>
            <select
              className="finp"
              value={kind}
              onChange={(e) => setKind(e.target.value as 'mcp' | 'api')}
            >
              <option value="mcp">{m.tool_kind_mcp()}</option>
              <option value="api">{m.tool_kind_api()}</option>
            </select>
          </label>
          <label className="field">
            <span>{m.tool_auth()}</span>
            <select
              className="finp"
              value={kind === 'api' && auth === 'oauth' ? 'none' : auth}
              onChange={(e) => setAuth(e.target.value as Tool['auth'])}
            >
              {kind === 'mcp' ? <option value="oauth">{m.tool_auth_oauth()}</option> : null}
              <option value="key">{m.tool_auth_key()}</option>
              <option value="none">{m.tool_auth_none()}</option>
            </select>
          </label>
          {auth === 'key' && !offer ? (
            <>
              <label className="field">
                <span>{m.tool_key()}</span>
                <input
                  className="finp"
                  type="password"
                  autoComplete="off"
                  required
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
                <small className="muted">{m.tool_key_sealed()}</small>
              </label>
              <label className="field">
                <span>{m.tool_header()}</span>
                <input
                  className="finp"
                  value={header}
                  pattern="[A-Za-z0-9\-]+"
                  onChange={(e) => setHeader(e.target.value)}
                />
                <small className="muted">{m.tool_header_hint()}</small>
              </label>
            </>
          ) : null}
          <button className="btn pri" type="submit" disabled={busy}>
            {m.tools_connect()}
          </button>
        </form>
      </div>
    </aside>
  );
}

/** One tool: its state, a right for each action, how to use it, what went out. */
export function ToolSheet({ id }: Readonly<{ id: string }>) {
  const { refresh, revision, toast } = useConsole();
  const close = useClose();
  const list = useTools(revision);
  const tool = list?.tools.find((t) => t.id === id);
  const [calls, setCalls] = useState<ToolCall[]>([]);
  const [words, setWords] = useState('');
  const [notes, setNotes] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<{ calls: ToolCall[] }>('GET', `/v1/me/tool-calls?tool=${id}`).then(
      (r) => setCalls(r.calls),
      () => setCalls([]),
    );
  }, [id, revision]);
  const shown = useMemo(() => {
    const w = words.trim().toLowerCase();
    return (tool?.actions ?? []).filter(
      (a) => !w || `${a.title} ${a.name} ${a.description}`.toLowerCase().includes(w),
    );
  }, [tool, words]);

  async function act(run: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await run();
      await refresh();
      toast(done);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const patch = (body: unknown, done = m.toast_tool_saved()) =>
    act(() => call('PATCH', `/v1/me/tools/${id}`, body), done);
  const setAll = (reads: boolean, right: ToolRight) =>
    patch({
      actions: Object.fromEntries(
        (tool?.actions ?? []).filter((a) => a.reads === reads).map((a) => [a.name, { right }]),
      ),
    });
  async function again() {
    if (tool?.auth === 'oauth' && tool.state !== 'connected') {
      try {
        await signInTool(id, backHere());
      } catch (error) {
        toast(failure(error), { refused: true });
      }
      return;
    }
    await act(() => call('POST', `/v1/me/tools/${id}/refresh`), m.toast_tool_saved());
  }
  async function remove() {
    if (!confirm(m.tool_remove_sure({ name: tool?.name ?? '' }))) return;
    await act(() => call('DELETE', `/v1/me/tools/${id}`), m.toast_tool_removed());
    close();
  }
  if (!list) return <aside className="sheet on" />;
  if (!tool)
    return (
      <aside className="sheet on">
        <SheetHead title={m.tools_title()} />
        <div className="sh-b">
          <p className="muted">{m.error_tool_not_found()}</p>
        </div>
      </aside>
    );

  return (
    <aside className="sheet on" aria-label={tool.name}>
      <SheetHead title={tool.name} />
      <div className="sh-b">
        <div className="crow ts-h">
          <span className="lg">
            <Icon name={toolLogo(tool.preset)} />
          </span>
          <div className="body">
            <div className="ttl">
              <span className={tool.state === 'connected' && !tool.paused ? 'state ok' : 'state'}>
                <i />
                {tool.paused ? m.tool_state_paused() : TOOL_STATE[tool.state]()}
              </span>
            </div>
            <p>{tool.state === 'broken' ? doorText(tool.detail) : tool.address}</p>
          </div>
          <button
            className={`sw${tool.paused ? ' off' : ''}`}
            type="button"
            role="switch"
            aria-checked={!tool.paused}
            aria-label={m.tool_pause()}
            onClick={() => void patch({ paused: !tool.paused })}
          />
        </div>
        {tool.state !== 'connected' ? (
          <button
            className="btn pri"
            type="button"
            style={{ marginTop: 12 }}
            disabled={busy}
            onClick={() => void again()}
          >
            {tool.auth === 'oauth' ? m.tool_sign_in() : m.tool_reconnect()}
          </button>
        ) : null}

        {tool.actions.length ? (
          <>
            <div className="sh-sec">
              {m.tool_actions()}
              <span className="muted"> · {tool.actions.length}</span>
            </div>
            <div className="acts" style={{ marginBottom: 10 }}>
              <button
                className="btn sm"
                type="button"
                disabled={busy}
                onClick={() => void setAll(true, 'yes')}
              >
                {m.tool_all_reads()}
              </button>
              <button
                className="btn sm"
                type="button"
                disabled={busy}
                onClick={() => void setAll(false, 'ask')}
              >
                {m.tool_all_writes()}
              </button>
            </div>
            {tool.actions.length > 8 ? (
              <input
                className="finp"
                type="search"
                placeholder={m.tool_actions_search()}
                aria-label={m.tool_actions_search()}
                value={words}
                onChange={(e) => setWords(e.target.value)}
                style={{ marginBottom: 10 }}
              />
            ) : null}
            <section className="blk">
              {shown.map((a) => (
                <ActionRow
                  key={a.name}
                  action={a}
                  busy={busy}
                  onSet={(said) => void patch({ actions: { [a.name]: said } })}
                />
              ))}
            </section>
          </>
        ) : null}

        <form
          className="form"
          style={{ marginTop: 20 }}
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void patch({ notes: notes ?? tool.notes }).then(() => setNotes(null));
          }}
        >
          <label className="field">
            <span>{m.tool_notes()}</span>
            <textarea
              className="finp"
              rows={3}
              maxLength={2000}
              value={notes ?? tool.notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <small className="muted">{m.tool_notes_hint()}</small>
          </label>
          {notes !== null && notes !== tool.notes ? (
            <button className="btn sm" type="submit" disabled={busy}>
              {m.save()}
            </button>
          ) : null}
        </form>

        <div className="sh-sec">{m.tool_history()}</div>
        {calls.length ? (
          <div className="hist">
            {calls.map((c) => (
              <div key={c.id}>
                <b>{c.action}</b> · {CALL_STATE[c.state]()}
                <small>
                  {formatTime(c.createdAt)} · {CALL_VIA[c.via]()}
                  {c.why ? ` · ${c.why}` : ''}
                  {c.state === 'failed' ? ` · ${doorText(c.result)}` : ''}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">{m.tool_history_none()}</p>
        )}
        <div className="acts" style={{ marginTop: 22 }}>
          {tool.state === 'connected' ? (
            <button className="btn sm" type="button" disabled={busy} onClick={() => void again()}>
              {m.tool_refresh()}
            </button>
          ) : null}
          <button className="btn sm ghost danger" type="button" onClick={() => void remove()}>
            <Icon name="i-x" />
            {m.tool_remove()}
          </button>
        </div>
      </div>
    </aside>
  );
}

/** An action, its right as three choices, and the values the person imposes. */
function ActionRow({
  action,
  busy,
  onSet,
}: Readonly<{
  action: ToolAction;
  busy: boolean;
  onSet: (said: { right?: ToolRight; fixed?: ToolAction['fixed'] }) => void;
}>) {
  const [open, setOpen] = useState(false);
  const simple = Object.entries(action.schema.properties ?? {}).flatMap(([key, p]) => {
    const type = [p.type].flat().find((t) => t && t !== 'null');
    return type === 'string' || type === 'number' || type === 'integer' || type === 'boolean'
      ? [{ key, type }]
      : [];
  });
  const count = Object.keys(action.fixed).length;
  return (
    <div className="ta">
      <div className="ta-h">
        <button
          className="ta-t"
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <b>{action.title}</b>
          {action.reads ? <small>{m.tool_reads()}</small> : null}
          {count ? <span className="chip">{count}</span> : null}
        </button>
        <div
          className="seg"
          role="radiogroup"
          aria-label={m.tool_right_label({ action: action.title })}
        >
          {RIGHTS.map(({ right, name }) => (
            <button
              key={right}
              type="button"
              role="radio"
              aria-checked={action.right === right}
              className={action.right === right ? 'on' : ''}
              disabled={busy}
              onClick={() => onSet({ right })}
            >
              {name()}
            </button>
          ))}
        </div>
      </div>
      {open ? (
        <div className="ta-b">
          <p className="muted">{action.description}</p>
          {simple.length ? (
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                const said = new FormData(e.currentTarget);
                onSet({
                  fixed: Object.fromEntries(
                    simple.flatMap(({ key, type }): [string, string | number | boolean][] => {
                      const v = String(said.get(key) ?? '').trim();
                      if (!v) return [];
                      if (type === 'boolean') return [[key, v === 'true']];
                      if (type === 'string') return [[key, v]];
                      return Number.isFinite(Number(v)) ? [[key, Number(v)]] : [];
                    }),
                  ),
                });
              }}
            >
              <span className="ta-f">{m.tool_fixed()}</span>
              <small className="muted">{m.tool_fixed_hint()}</small>
              <div className="ta-g">
                {simple.map(({ key, type }) => (
                  <label className="field" key={key}>
                    <span>{key}</span>
                    <input
                      className="finp"
                      name={key}
                      inputMode={type === 'number' || type === 'integer' ? 'decimal' : undefined}
                      placeholder={type === 'boolean' ? 'true / false' : ''}
                      defaultValue={String(action.fixed[key] ?? '')}
                    />
                  </label>
                ))}
              </div>
              <button className="btn sm" type="submit" disabled={busy}>
                {m.save()}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** One call that waits for the person's word: what will be sent, then yes, always or no. */
export function WaitingCall({
  waiting,
  onDecided,
}: Readonly<{ waiting: ToolCall; onDecided: (state: string, text: string) => void }>) {
  const { toast } = useConsole();
  const [busy, setBusy] = useState(false);
  async function decide(accept: boolean, always = false) {
    setBusy(true);
    try {
      const r = await call<{ state: string; text?: string }>(
        'POST',
        `/v1/me/tool-calls/${waiting.id}/decide`,
        { accept, always },
      );
      toast(
        r.state === 'refused'
          ? m.toast_call_refused()
          : r.state === 'done'
            ? m.toast_call_done()
            : m.toast_call_failed({ reason: doorText((r.text ?? '').slice(0, 160)) }),
        r.state === 'failed' ? { refused: true } : {},
      );
      onDecided(r.state, r.text ?? '');
    } catch (error) {
      toast(failure(error), { refused: true });
      onDecided('gone', '');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="dc">
      <span className="av">
        <Icon name={toolLogo(waiting.preset)} />
      </span>
      <div className="body">
        <b>{m.tool_asks({ tool: waiting.tool, action: waiting.action })}</b>
        <small>
          {CALL_VIA[waiting.via]()}
          {waiting.why ? ` · « ${waiting.why} »` : ''}
        </small>
        <details className="tw">
          <summary>{m.tool_what_goes()}</summary>
          <dl>
            {inputLines(waiting.input).map(({ key, value }) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
      <div className="acts">
        <button
          className="btn sm pri"
          type="button"
          disabled={busy}
          onClick={() => void decide(true)}
        >
          {m.accept()}
        </button>
        <button
          className="btn sm"
          type="button"
          disabled={busy}
          onClick={() => void decide(true, true)}
        >
          {m.tool_always()}
        </button>
        <button
          className="btn sm ghost"
          type="button"
          disabled={busy}
          onClick={() => void decide(false)}
        >
          {m.refuse()}
        </button>
      </div>
    </div>
  );
}
