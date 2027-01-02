import { useNavigate, useRouter } from '@tanstack/react-router';
import { assistantLogo, BRANDS, Icon } from '@trame/design';
import { accessPath, accessSheet, type Access } from './access.ts';
import { call } from '@/shared/data/api.ts';
import { canApply } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { formatDate } from '@/shared/words/format.ts';
import { allHolders } from '@/shared/words/holders.tsx';
import * as m from '@/paraglide/messages.js';

/**
 * Settings › Access (spec 039): one list of what reads or writes in the person's place, their AIs
 * and the space's programs, each with its state, what it may do and a pause; then how to add one.
 */
export function AccessSection({ accesses, url }: Readonly<{ accesses: Access[]; url: string }>) {
  const { toast, space, structure } = useConsole();
  const navigate = useNavigate();
  const router = useRouter();
  const editor = canApply(space.role);
  const holders = new Set(allHolders(structure).map((h) => h.id));
  const open = (add: string) =>
    void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, add }) });

  async function pause(a: Access) {
    try {
      const done = await call<{ change?: string }>('POST', accessPath(space.id, a), {
        paused: !a.paused,
      });
      toast(
        a.paused
          ? m.toast_access_resumed({ name: a.name })
          : m.toast_access_paused({ name: a.name }),
        done.change ? { undo: done.change } : {},
      );
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(url).catch(() => null);
    toast(m.assistant_copied());
  }

  /** What it may do, in one line: its right, the apps set apart, verify, today's calls. */
  function summary(a: Access): string {
    const set = Object.entries(a.rights).filter(
      ([holder, right]) => holders.has(holder) && (a.kind === 'assistant' || right !== 'none'),
    ).length;
    const may =
      a.kind === 'program'
        ? set
          ? m.access_apps_set({ count: set })
          : m.access_summary_none()
        : (a.access === 'edit' ? m.assistant_summary_edit() : m.assistant_summary_read()) +
          (set ? ` (${m.access_apps_set({ count: set })})` : '');
    const used =
      a.dailyLimit !== null
        ? m.access_used_of({ used: a.usedToday, limit: a.dailyLimit })
        : a.usedToday
          ? m.access_used_today({ count: a.usedToday })
          : a.kind === 'assistant' && a.lastUsedAt
            ? m.assistant_used({ date: formatDate(a.lastUsedAt.slice(0, 10)) })
            : null;
    return [may, a.verify ? m.access_summary_verify() : null, used].filter(Boolean).join(' · ');
  }

  return (
    <>
      <div className="sec-h">
        <h3>{m.access_title()}</h3>
        <span className="n">{accesses.length}</span>
      </div>
      <p className="muted fnote lead">{m.access_lead()}</p>
      <section className="blk">
        {accesses.length ? null : <p className="empty">{m.access_none()}</p>}
        {accesses.map((a) => (
          <div className="crow" key={accessSheet(a)}>
            <span className="lg">
              <Icon name={a.kind === 'assistant' ? assistantLogo(a.name) : 'i-code'} />
            </span>
            <div className="body">
              <div className="ttl">
                <b>{a.name}</b>
                <span className={`state${a.paused ? '' : ' ok'}`}>
                  <i />
                  {a.paused
                    ? m.assistant_paused()
                    : a.kind === 'assistant'
                      ? m.assistant_connected()
                      : m.access_state_key()}
                </span>
              </div>
              <p>{summary(a)}</p>
            </div>
            <div className="crow-acts">
              <button className="btn sm" type="button" onClick={() => open(accessSheet(a))}>
                {m.access_settings()}
              </button>
              {a.kind === 'assistant' || editor ? (
                <button
                  className={`sw${a.paused ? ' off' : ''}`}
                  type="button"
                  role="switch"
                  aria-checked={!a.paused}
                  aria-label={m.access_active_label({ name: a.name })}
                  onClick={() => void pause(a)}
                />
              ) : null}
            </div>
          </div>
        ))}
      </section>
      <p className="muted fnote">{m.access_rule()}</p>

      <div className="sec-h">
        <h3>{m.access_add()}</h3>
      </div>
      <section className="blk">
        <div className="crow">
          <span className="lg">
            <Icon name="i-plug" />
          </span>
          <div className="body">
            <div className="ttl">
              <b>{m.assistant_add()}</b>
              <Icon name={BRANDS.claude!.icon} />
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
        {editor ? (
          <div className="crow">
            <span className="lg">
              <Icon name="i-code" />
            </span>
            <div className="body">
              <div className="ttl">
                <b>{m.access_program()}</b>
              </div>
              <p>{m.access_program_text()}</p>
            </div>
            <div className="crow-acts">
              <button className="btn sm" type="button" onClick={() => open('program')}>
                <Icon name="i-plus" />
                {m.access_give()}
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}
