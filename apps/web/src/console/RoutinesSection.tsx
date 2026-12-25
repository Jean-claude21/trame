import { useState } from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { OnDevice } from './OnDevice.tsx';
import { call, canApply, type Member, type Routine } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { formatMoment, myTimeZone, routineSentence } from './routines.ts';
import { Morning } from './Morning.tsx';
import * as m from '@/paraglide/messages.js';

/** Why a routine did not reach the person. */
export const REASON: Record<string, () => string> = {
  not_a_member: m.routine_failed_not_a_member,
  messenger_not_linked: m.routine_failed_messenger_not_linked,
  no_device: m.routine_failed_no_device,
  template_not_found: m.routine_failed_template,
  type_not_found: m.routine_failed_type,
  forbidden: m.routine_failed_right,
  value_required: m.routine_failed_value,
  value_not_unique: m.routine_failed_value,
  interrupted: m.routine_failed_interrupted,
  ask_failed: m.routine_failed_ask,
  assistant_unavailable: m.routine_failed_ask,
  assistant_day_spent: m.routine_failed_day_spent,
  drive_not_connected: m.copy_connect,
  plan_plus: m.error_plan_plus,
  drive_unavailable: m.copy_unavailable,
};

/** Where a routine speaks, as its line says it: to me, or to someone else. */
const BY: Record<
  NonNullable<Routine['where']>,
  { mine: () => string; other: (who: { email: string }) => string }
> = {
  email: { mine: m.routine_by_email, other: m.routine_by_email_for },
  device: { mine: m.routine_by_device, other: m.routine_by_device_for },
  messenger: { mine: m.routine_by_messenger, other: m.routine_by_messenger_for },
  chat: { mine: m.routine_by_chat, other: m.routine_by_chat_for },
  space: { mine: m.routine_by_space, other: m.routine_by_space_for },
};

/** Settings › Routines (mockup `routines` tab): sentences, next time, pause, try, remove. */
export function RoutinesSection({
  routines: every,
  members,
}: Readonly<{ routines: Routine[]; members: Member[] }>) {
  const { viewer, space, structure, submit, toast } = useConsole();
  // One's own message of the morning is set just above.
  const routines = every.filter((r) => r.what.kind !== 'morning' || r.accountId !== viewer.id);
  const navigate = useNavigate();
  const router = useRouter();
  const [trying, setTrying] = useState<string | null>(null);
  const editor = canApply(space.role);
  const emailOf = (id: string) => members.find((x) => x.accountId === id)?.email ?? '?';

  async function change(body: Parameters<typeof submit>[0], done: string) {
    if (await submit(body, done)) await router.invalidate();
  }
  async function attempt(r: Routine) {
    setTrying(r.id);
    try {
      const result = await call<{ state: string; detail: string | null }>(
        'POST',
        `/v1/spaces/${space.id}/routines/${r.id}/run`,
      );
      toast(
        result.state === 'sent'
          ? r.what.kind === 'create'
            ? m.routine_tried_created()
            : r.what.kind === 'tidy'
              ? m.routine_tried_tidy()
              : r.what.kind === 'copy'
                ? m.routine_tried_copy()
                : r.what.kind === 'ask'
                  ? m.routine_tried_ask()
                  : m.routine_tried_sent()
          : result.state === 'nothing'
            ? r.what.kind === 'tidy'
              ? m.routine_tidy_nothing()
              : m.routine_tried_nothing()
            : m.routine_failed({
                reason: (REASON[result.detail ?? ''] ?? m.routine_failed_delivery)(),
              }),
      );
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setTrying(null);
    }
  }

  return (
    <>
      <Morning />
      <div className="sec-h">
        <h3>{m.settings_routines()}</h3>
        <span className="n">{routines.length}</span>
      </div>
      <section className="blk" id="routines">
        {routines.map((r) => {
          const sentence = routineSentence(r, structure);
          const mine = r.accountId === viewer.id;
          const where = mine
            ? BY[r.where ?? 'email'].mine()
            : BY[r.where ?? 'email'].other({ email: emailOf(r.accountId) });
          const failed = r.lastState === 'failed';
          return (
            <div className={`tg rt${r.paused ? ' dim-row' : ''}`} key={r.id}>
              <div className="body">
                <b>{sentence}</b>
                <small>
                  {`${where} · `}
                  {r.lastState === 'running' ? `${m.routine_running()} · ` : ''}
                  {r.paused ? (
                    m.routine_paused()
                  ) : !r.nextRunAt ? (
                    m.routine_over()
                  ) : (
                    <OnDevice>{m.routine_next({ when: formatMoment(r.nextRunAt) })}</OnDevice>
                  )}
                </small>
                {failed ? (
                  <small className="err-line">
                    {m.routine_failed({
                      reason: (REASON[r.lastDetail ?? ''] ?? m.routine_failed_delivery)(),
                    })}
                  </small>
                ) : null}
              </div>
              {editor ? (
                <button
                  className="btn sm"
                  type="button"
                  disabled={trying === r.id}
                  onClick={() => void attempt(r)}
                >
                  {m.routine_try()}
                </button>
              ) : null}
              <button
                className={`sw${r.paused ? ' off' : ''}`}
                type="button"
                role="switch"
                aria-checked={!r.paused}
                aria-label={m.routine_pause_label({ what: sentence })}
                disabled={space.role === 'read'}
                onClick={() =>
                  void change(
                    {
                      ops: [{ op: 'routine.update', routine: r.id, values: { paused: !r.paused } }],
                    },
                    r.paused ? m.toast_routine_resumed() : m.toast_routine_paused(),
                  )
                }
              />
              {space.role !== 'read' ? (
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={m.routine_delete()}
                  title={m.routine_delete()}
                  onClick={() =>
                    void change(
                      { ops: [{ op: 'routine.delete', routine: r.id }] },
                      m.toast_routine_deleted(),
                    )
                  }
                >
                  <Icon name="i-x" />
                </button>
              ) : null}
            </div>
          );
        })}
        {routines.length ? null : <div className="empty">{m.routines_empty()}</div>}
      </section>
      {space.role !== 'read' ? (
        <button
          className="btn sm"
          type="button"
          style={{ alignSelf: 'flex-start', marginTop: 10 }}
          onClick={() =>
            void navigate({
              to: '.',
              search: (prev: Record<string, unknown>) => ({ ...prev, add: 'routine' }),
            })
          }
        >
          <Icon name="i-plus" />
          {m.routine_add()}
        </button>
      ) : null}
      <p className="muted fnote">
        <OnDevice>{m.routines_rule({ zone: myTimeZone() })}</OnDevice>
      </p>

      <div className="sec-h">
        <h3>{m.sched_title()}</h3>
      </div>
      <p className="muted fnote">{m.sched_lead()}</p>
      <button
        className="btn sm"
        type="button"
        style={{ alignSelf: 'flex-start', marginTop: 10 }}
        onClick={() =>
          void navigate({
            to: '.',
            search: (prev: Record<string, unknown>) => ({ ...prev, add: 'scheduled' }),
          })
        }
      >
        <Icon name="i-repeat" />
        {m.sched_open_guide()}
      </button>
    </>
  );
}
