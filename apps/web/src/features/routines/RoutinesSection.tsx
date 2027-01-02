import { useEffect, useState } from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { call } from '@/shared/data/api.ts';
import { canApply, type Member } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import {
  formatMoment,
  isWay,
  myTimeZone,
  routineSentence,
  throughWays,
  waysIn,
  type Speaks,
} from '@/shared/words/routines.ts';
import { Ways } from '@/shared/ui/Ways.tsx';
import { CostSoFar, isService, ServiceWork } from '@/features/services/index.ts';

import { isPress, isRule, RuleCard, type Held } from './RuleCard.tsx';
import { Morning } from './Morning.tsx';
import { IdeasRoutine } from './IdeasRoutine.tsx';
import { REASON } from './reasons.ts';
import * as m from '@/paraglide/messages.js';

/** Where a routine speaks, as its line says it: to me, or to someone else. */
const BY: Record<Speaks, { mine: () => string; other: (who: { email: string }) => string }> = {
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
  // One's own message of the morning and ideas are set just above.
  const routines = every.filter(
    (r) => !['morning', 'ideas'].includes(r.what.kind) || r.accountId !== viewer.id,
  );
  const navigate = useNavigate();
  const router = useRouter();
  const [trying, setTrying] = useState<string | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editor = canApply(space.role);
  // What rules hold for a yes; read again with the routines, which change when it is answered.
  const [held, setHeld] = useState<Held[]>([]);
  const ruled = every.some(isRule);
  useEffect(() => {
    if (!ruled) return;
    call<{ held: Held[] }>('GET', `/v1/me/held?space=${space.id}`).then(
      (answer) => setHeld(answer.held),
      () => undefined,
    );
  }, [ruled, every, space.id]);
  const emailOf = (id: string) => members.find((x) => x.accountId === id)?.email ?? '?';

  async function change(body: Parameters<typeof submit>[0], done: string) {
    if (await submit(body, done)) await router.invalidate();
  }
  async function attempt(r: Routine) {
    // It leaves for real: said before, once.
    if (r.what.kind === 'act') {
      const asked = r.when.kind === 'moments' ? m.routine_act_once : m.routine_act_now;
      if (!confirm(asked({ name: r.what.name }))) return;
    }
    setTrying(r.id);
    try {
      const result = await call<{ state: string; detail: string | null }>(
        'POST',
        `/v1/spaces/${space.id}/routines/${r.id}/run`,
      );
      const missed = result.state === 'sent' ? REASON[result.detail ?? ''] : undefined;
      toast(
        missed
          ? m.routine_partly_sent({ reason: missed() })
          : result.state === 'sent'
            ? r.what.kind === 'bring'
              ? m.routine_tried_bring()
              : r.what.kind === 'act'
                ? m.routine_tried_act()
                : r.what.kind === 'create'
                  ? m.routine_tried_created()
                  : r.what.kind === 'tidy'
                    ? m.routine_tried_tidy()
                    : r.what.kind === 'copy'
                      ? m.routine_tried_copy()
                      : r.what.kind === 'ask'
                        ? m.routine_tried_ask()
                        : m.routine_tried_sent()
            : result.state === 'nothing'
              ? r.what.kind === 'bring'
                ? (REASON[result.detail ?? '']?.() ?? m.routine_bring_nothing())
                : r.what.kind === 'tidy'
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
      <IdeasRoutine />
      <div className="sec-h">
        <h3>{m.settings_routines()}</h3>
        <span className="n">{routines.length}</span>
      </div>
      <section className="blk" id="routines">
        {routines.map((r) => {
          const sentence = routineSentence(r, structure);
          const mine = r.accountId === viewer.id;
          const ways = waysIn(r);
          const where = ways
            .map((way) => (mine ? BY[way].mine() : BY[way].other({ email: emailOf(r.accountId) })))
            .join(', ');
          const failed = r.lastState === 'failed';
          // Said by one way at least: which one was missed is told, without calling it a failure.
          const partly =
            r.lastState === 'sent' || (isService(r.what) && r.lastState === 'nothing')
              ? REASON[r.lastDetail ?? '']
              : undefined;
          const movable =
            space.role !== 'read' && (['tidy', 'bring'].includes(r.what.kind) || ways.some(isWay));
          return (
            <div className={`tg rt${r.paused ? ' dim-row' : ''}`} key={r.id}>
              <div className="body">
                <b>{sentence}</b>
                <small>
                  {movable ? (
                    <button
                      className="ways-b"
                      type="button"
                      aria-expanded={placing === r.id}
                      title={m.ways_change()}
                      onClick={() => setPlacing(placing === r.id ? null : r.id)}
                    >
                      {where}
                      <Icon name="i-down" />
                    </button>
                  ) : (
                    where
                  )}
                  {' · '}
                  {r.lastState === 'running' ? `${m.routine_running()} · ` : ''}
                  {r.paused ? (
                    isRule(r) && !r.tried && !isPress(r) ? (
                      m.rule_untried()
                    ) : (
                      m.routine_paused()
                    )
                  ) : r.when.kind === 'event' ? (
                    r.lastRunAt ? (
                      <OnDevice>{m.rule_last({ when: formatMoment(r.lastRunAt) })}</OnDevice>
                    ) : (
                      m.rule_waits()
                    )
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
                {partly ? (
                  <small className="err-line">{m.routine_partly({ reason: partly() })}</small>
                ) : null}
                {isService(r.what) ? (
                  <CostSoFar
                    routine={{ ...r, what: r.what }}
                    mine={mine}
                    onSave={(what) =>
                      change(
                        { ops: [{ op: 'routine.update', routine: r.id, values: { what } }] },
                        m.toast_saved(),
                      )
                    }
                  />
                ) : null}
                {isService(r.what) ? <ServiceWork what={r.what} /> : null}
                {isRule(r) ? (
                  <RuleCard
                    key={`${r.id}${r.paused}`}
                    routine={r}
                    mine={mine && editor}
                    held={held.filter((h) => h.routineId === r.id)}
                  />
                ) : null}
                {movable && placing === r.id ? (
                  <Ways
                    label={m.routine_where()}
                    ways={ways.filter(isWay)}
                    disabled={saving}
                    {...(r.what.kind === 'tidy'
                      ? { silent: m.tidy_silent() }
                      : r.what.kind === 'bring'
                        ? { silent: m.setup_told_none() }
                        : {})}
                    onChange={(next) => {
                      setSaving(true);
                      void change(
                        {
                          ops: [
                            { op: 'routine.update', routine: r.id, values: throughWays(r, next) },
                          ],
                        },
                        m.toast_saved(),
                      ).finally(() => setSaving(false));
                    }}
                  />
                ) : null}
              </div>
              {editor && !isRule(r) && (mine || !isService(r.what)) ? (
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
                disabled={
                  space.role === 'read' ||
                  (isRule(r) && (!mine || (r.paused && !r.tried && !isPress(r))))
                }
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
