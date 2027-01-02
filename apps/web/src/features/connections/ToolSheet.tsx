import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { useConsole, failure } from '@/shared/data/context.tsx';
import { useClose, SheetHead } from '@/shared/ui/SheetHead.tsx';
import { formatTime } from '@/shared/words/format.ts';
import {
  type ToolRight,
  useTools,
  type ToolCall,
  signsAgain,
  signInTool,
  toolName,
  toolLogo,
  troubleOf,
  addressShown,
  CALL_STATE,
  CALL_VIA,
  doorText,
  type ToolAction,
} from '@/shared/data/tools.ts';
import { isHouse, euros } from '@/shared/words/credit.ts';
import { actionTitle } from '@/features/services/index.ts';
import { TOOL_STATE, aboutTool } from './ToolRows.tsx';
import * as m from '@/paraglide/messages.js';
import { backHere } from './AddToolSheet.tsx';

const RIGHTS: { right: ToolRight; name: () => string }[] = [
  { right: 'yes', name: m.tool_right_yes },
  { right: 'ask', name: m.tool_right_ask },
  { right: 'no', name: m.tool_right_no },
];

/** A known service's words, its https addresses opened in a click. */
function Linked({ text }: Readonly<{ text: string }>) {
  return text.split(/(https:\/\/[^\s"<>]+)/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part.replace(/[.,;)]+$/, '')} target="_blank" rel="noreferrer">
        {part}
      </a>
    ) : (
      part
    ),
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
    if (tool && signsAgain(tool)) {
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
        <SheetHead title={m.talk_services()} />
        <div className="sh-b">
          <p className="muted">{m.error_tool_not_found()}</p>
        </div>
      </aside>
    );

  const offer = list.offered.find((o) => o.id === tool.preset);
  return (
    <aside className="sheet on" aria-label={toolName(tool)}>
      <SheetHead title={toolName(tool)} />
      <div className="sh-b">
        <div className="crow ts-h">
          <span className="lg">
            <Icon name={toolLogo(tool.preset, tool.address)} />
          </span>
          <div className="body">
            <div className="ttl">
              <span className={tool.state === 'connected' && !tool.paused ? 'state ok' : 'state'}>
                <i />
                {tool.paused ? m.tool_state_paused() : TOOL_STATE[tool.state]()}
              </span>
            </div>
            <p>
              {tool.state === 'broken'
                ? troubleOf(tool, offer?.account)
                : isHouse(tool)
                  ? aboutTool(tool.preset)
                  : addressShown(tool)}
            </p>
            {tool.state === 'broken' && tool.words ? (
              <small className="muted ts-said">
                {m.door_words()} {tool.preset ? <Linked text={tool.words} /> : tool.words}
              </small>
            ) : null}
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
            {signsAgain(tool)
              ? m.tool_sign_in()
              : tool.auth === 'oauth'
                ? m.service_again()
                : m.tool_reconnect()}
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
                  action={{ ...a, title: actionTitle(tool, a) }}
                  carries={list.offered.some(
                    (o) => o.address === tool.address && o.carries === a.name,
                  )}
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
                <b>{actionTitle(tool, { name: c.action, title: c.action })}</b> ·{' '}
                {CALL_STATE[c.state]()}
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
          {tool.state === 'connected' && !isHouse(tool) ? (
            <button className="btn sm" type="button" disabled={busy} onClick={() => void again()}>
              {m.tool_refresh()}
            </button>
          ) : null}
          {isHouse(tool) ? null : (
            <button className="btn sm ghost danger" type="button" onClick={() => void remove()}>
              <Icon name="i-x" />
              {m.tool_remove()}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

/** An action, its right as three choices, and the values the person imposes. */
function ActionRow({
  action,
  carries,
  busy,
  onSet,
}: Readonly<{
  action: ToolAction;
  /** A catalogue's: one name for reading and for acting. */
  carries: boolean;
  busy: boolean;
  onSet: (said: { right?: ToolRight; fixed?: ToolAction['fixed']; inner?: string[] }) => void;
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
          {action.price ? (
            <small>{m.house_price({ price: euros(action.price) })}</small>
          ) : action.upTo ? (
            <small>{m.house_up_to({ price: euros(action.upTo) })}</small>
          ) : action.reads ? (
            <small>{m.tool_reads()}</small>
          ) : null}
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
      {carries && action.right !== 'no' ? (
        <p className="muted ta-in">
          {action.right === 'ask' ? m.tool_carries_ask() : m.tool_carries_yes()}
        </p>
      ) : null}
      {action.right === 'ask' && action.inner?.length ? (
        <ul className="ta-in" aria-label={m.tool_carries_let()}>
          {action.inner.map((name) => (
            <li key={name}>
              <span>{m.tool_carries_goes({ name })}</span>
              <button
                className="btn sm ghost"
                type="button"
                disabled={busy}
                onClick={() => onSet({ inner: action.inner!.filter((n) => n !== name) })}
              >
                {m.tool_carries_back()}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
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
