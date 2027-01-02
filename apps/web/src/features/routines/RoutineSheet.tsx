import { useCallback, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { canApply } from '@/shared/data/shapes.ts';
import type { RoutineInput, RoutineWhat, Way } from '@/shared/data/routineShapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { SheetHead, useClose } from '@/shared/ui/SheetHead.tsx';
import { Hours } from '@/shared/ui/Hours.tsx';
import { ServiceSetup, CostAhead, isService, ServiceWork } from '@/features/services/index.ts';
import { limitHolds } from '@/shared/words/credit.ts';

import {
  formatMoment,
  fromClocks,
  monthName,
  myTimeZone,
  nowClock,
  previewNext,
  routineSentence,
  settled,
  WEEKDAY,
} from '@/shared/words/routines.ts';
import { Ways } from '@/shared/ui/Ways.tsx';
import { useDevices } from '@/shared/data/push.ts';
import * as m from '@/paraglide/messages.js';

type When = 'once' | 'daily' | 'weekly' | 'monthly' | 'deadline';
type What = 'remind' | 'ask' | 'skill' | 'create' | 'bring' | 'act';

/** « Nouvelle routine » (mockup `routine` sheet): quand → quoi → où, a sentence and its next time. */
export function RoutineSheet() {
  const { space, structure, submit } = useConsole();
  const close = useClose();
  const router = useRouter();
  const dated = structure.types.flatMap((t) =>
    t.fields.filter((f) => f.kind === 'date').map((f) => ({ type: t, field: f })),
  );
  const [when, setWhen] = useState<When>('daily');
  const [once, setOnce] = useState('');
  const [day, setDay] = useState(0);
  const [monthDay, setMonthDay] = useState(1);
  const [months, setMonths] = useState<number[]>([]);
  const models = structure.types.flatMap((t) =>
    t.templates.map((template) => ({ type: t, template, id: `${t.id}:${template.key}` })),
  );
  const [model, setModel] = useState(models[0]?.id ?? '');
  const [hours, setHours] = useState(['07:00']);
  const at = fromClocks(hours);
  const [target, setTarget] = useState(dated[0] ? `${dated[0].type.id}:${dated[0].field.key}` : '');
  const [days, setDays] = useState('30, 0');
  const [what, setWhat] = useState<What>('remind');
  const [skillId, setSkillId] = useState(structure.skills[0]?.id ?? '');
  const [text, setText] = useState('');
  const devices = useDevices();
  const [chosen, setWhere] = useState<Way[] | null>(null);
  // Someone who turned a device on wants their reminders there, unless they say otherwise.
  const ways: Way[] = chosen ?? [devices.devices.length ? 'device' : 'email'];
  const [busy, setBusy] = useState(false);

  const [typeId, field] = target.split(':');
  const dayList = [
    ...new Set(
      days
        .split(/[,;\s]+/)
        .filter(Boolean)
        .map(Number),
    ),
  ].filter((n) => Number.isInteger(n) && n >= 0 && n <= 400);
  const remindText =
    text.trim() ||
    (when === 'deadline'
      ? m.routine_deadline_default({
          type: structure.types.find((t) => t.id === typeId)?.name ?? '',
        })
      : '');
  const writes = when !== 'deadline' && what === 'create';
  const asks = when !== 'deadline' && what === 'ask';
  const serves = when !== 'deadline' && (what === 'bring' || what === 'act') ? what : null;
  const [service, setService] = useState<RoutineWhat | null>(null);
  const [limit, setLimit] = useState<{ typed: string | null; euros: number } | null>(null);
  const onLimit = useCallback(
    (typed: string | null, euros: number) =>
      setLimit((had) => (had?.typed === typed && had.euros === euros ? had : { typed, euros })),
    [],
  );
  // What a service brings comes in silently, unless they ask to be told.
  // On a condition, they do: it needs a way to reach them.
  const tells = service?.kind === 'bring' && Boolean(service.tell);
  const told: Way[] = what === 'bring' && !tells ? (chosen ?? []) : ways;
  const [follows, setFollows] = useState('');
  const [modelType = '', modelKey = ''] = model.split(':');
  const routine: RoutineInput = {
    when:
      when === 'once'
        ? { kind: 'moments', moments: [{ at: once.slice(0, 16) }] }
        : when === 'daily'
          ? { kind: 'daily', ...at }
          : when === 'weekly'
            ? { kind: 'weekly', day, ...at }
            : when === 'monthly'
              ? {
                  kind: 'monthly',
                  day: monthDay,
                  ...(months.length ? { months } : {}),
                  ...at,
                }
              : {
                  kind: 'deadline',
                  type: typeId ?? '',
                  field: field ?? '',
                  days: dayList,
                  hour: at.hour,
                  minute: at.minute ?? 0,
                },
    what:
      serves && service
        ? limit && isService(service)
          ? { ...service, monthly: limit.euros }
          : service
        : when !== 'deadline' && what === 'skill'
          ? { kind: 'skill', skill: skillId, ...(text.trim() ? { text: text.trim() } : {}) }
          : writes
            ? { kind: 'create', type: modelType, template: modelKey }
            : asks
              ? { kind: 'ask', text: text.trim(), ...(follows ? { skill: follows } : {}) }
              : { kind: 'remind', text: remindText },
    // A skill is followed by the person's assistant: it goes to their chat.
    ...(writes || !told.length
      ? {}
      : { where: when !== 'deadline' && what === 'skill' ? 'chat' : settled(told) }),
    timeZone: myTimeZone(),
  };
  const ready =
    ((routine.what.kind === 'skill' && skillId !== '') ||
      (serves
        ? service?.kind === serves && (!limit || limitHolds(limit.euros))
        : writes
          ? model !== ''
          : remindText.length > 0)) &&
    (when !== 'once' || once > nowClock()) &&
    (when !== 'deadline' || (target && [1, 2, 3, 4].includes(dayList.length)));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const change = await submit(
      { ops: [{ op: 'routine.create', routine }] },
      m.toast_routine_created(),
    );
    setBusy(false);
    if (change) {
      await router.invalidate();
      close();
    }
  }

  return (
    <aside className="sheet on" aria-label={m.routine_new()}>
      <SheetHead title={m.routine_new()} />
      <div className="sh-b">
        <form className="form" onSubmit={save}>
          <label className="field">
            <span>{m.routine_when()}</span>
            <select className="finp" value={when} onChange={(e) => setWhen(e.target.value as When)}>
              <option value="once">{m.routine_when_once()}</option>
              <option value="daily">{m.routine_when_daily()}</option>
              <option value="weekly">{m.routine_when_weekly()}</option>
              <option value="monthly">{m.routine_when_monthly()}</option>
              <option value="deadline">{m.routine_when_deadline()}</option>
            </select>
          </label>
          {when === 'weekly' ? (
            <label className="field">
              <span>{m.routine_day()}</span>
              <select className="finp" value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {WEEKDAY.map((name, i) => (
                  <option key={i} value={i}>
                    {name()}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {when === 'monthly' ? (
            <>
              <label className="field">
                <span>{m.routine_month_day()}</span>
                <select
                  className="finp"
                  value={monthDay}
                  onChange={(e) => setMonthDay(Number(e.target.value))}
                  style={{ maxWidth: 140 }}
                >
                  {Array.from({ length: 31 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
                {monthDay > 28 ? <small className="muted">{m.routine_month_short()}</small> : null}
              </label>
              <div className="field">
                <span>{m.routine_months()}</span>
                <span className="choices months" role="group" aria-label={m.routine_months()}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <label className="check" key={n}>
                      <input
                        type="checkbox"
                        checked={months.includes(n)}
                        onChange={(e) =>
                          setMonths(
                            e.target.checked ? [...months, n] : months.filter((x) => x !== n),
                          )
                        }
                      />
                      {monthName(n)}
                    </label>
                  ))}
                </span>
              </div>
            </>
          ) : null}
          {when === 'deadline' ? (
            dated.length ? (
              <>
                <label className="field">
                  <span>{m.routine_field()}</span>
                  <select
                    className="finp"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    {dated.map(({ type, field: f }) => (
                      <option key={`${type.id}:${f.key}`} value={`${type.id}:${f.key}`}>
                        {type.name} · {f.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{m.routine_days()}</span>
                  <input
                    className="finp"
                    inputMode="numeric"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    style={{ maxWidth: 160 }}
                  />
                  <small className="muted">{m.routine_days_hint()}</small>
                </label>
              </>
            ) : (
              <p className="note">{m.routine_no_date()}</p>
            )
          ) : null}
          {when === 'once' ? (
            <label className="field">
              <span>{m.routine_once_when()}</span>
              <input
                className="finp"
                type="datetime-local"
                required
                min={nowClock()}
                value={once}
                onChange={(e) => setOnce(e.target.value)}
                style={{ maxWidth: 240 }}
              />
            </label>
          ) : null}
          <div className="field" hidden={when === 'once'}>
            <span>{m.routine_hour()}</span>
            <Hours
              hours={when === 'deadline' ? hours.slice(0, 1) : hours}
              onChange={setHours}
              only={when === 'deadline'}
            />
          </div>
          {when !== 'deadline' ? (
            <label className="field">
              <span>{m.routine_what()}</span>
              <select
                className="finp"
                value={what}
                onChange={(e) => setWhat(e.target.value as What)}
              >
                <option value="remind">{m.routine_what_remind()}</option>
                <option value="create">{m.routine_what_create()}</option>
                <option value="ask">{m.routine_what_ask()}</option>
                <option value="skill">{m.routine_what_skill()}</option>
                {canApply(space.role) ? (
                  <>
                    <option value="bring">{m.routine_what_bring()}</option>
                    <option value="act">{m.routine_what_act()}</option>
                  </>
                ) : null}
              </select>
            </label>
          ) : null}
          {when !== 'deadline' && what === 'skill' ? (
            structure.skills.length ? (
              <label className="field">
                <span>{m.routine_skill()}</span>
                <select
                  className="finp"
                  value={skillId}
                  onChange={(e) => setSkillId(e.target.value)}
                >
                  {structure.skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="note">{m.routine_skill_none()}</p>
            )
          ) : null}
          {serves ? (
            <ServiceSetup key={serves} kind={serves} onChange={setService} />
          ) : writes ? (
            models.length ? (
              <label className="field">
                <span>{m.routine_model()}</span>
                <select className="finp" value={model} onChange={(e) => setModel(e.target.value)}>
                  {models.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.type.name} · {x.template.name}
                    </option>
                  ))}
                </select>
                <small className="muted">{m.routine_model_what()}</small>
              </label>
            ) : (
              <p className="note">{m.routine_model_none()}</p>
            )
          ) : asks ? (
            <>
              <label className="field">
                <span>{m.routine_ask_text()}</span>
                <textarea
                  className="finp"
                  rows={4}
                  required
                  maxLength={2000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <small className="muted">{m.routine_ask_hint()}</small>
              </label>
              {structure.skills.length ? (
                <label className="field">
                  <span>{m.routine_ask_skill()}</span>
                  <select
                    className="finp"
                    value={follows}
                    onChange={(e) => setFollows(e.target.value)}
                  >
                    <option value="">{m.sched_none()}</option>
                    {structure.skills.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </>
          ) : (
            <label className="field">
              <span>
                {what === 'skill' && when !== 'deadline'
                  ? m.routine_skill_text()
                  : m.routine_text()}
              </span>
              <input
                className="finp"
                maxLength={400}
                value={text}
                placeholder={when === 'deadline' ? remindText : ''}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
          )}
          {what === 'skill' && when !== 'deadline' ? (
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
              {m.routine_skill_explained()}
            </p>
          ) : null}
          {writes || (what === 'skill' && when !== 'deadline') ? null : (
            <Ways
              label={what === 'bring' ? m.setup_told() : m.routine_where()}
              ways={told}
              onChange={setWhere}
              {...(what === 'bring' && !tells ? { silent: m.setup_told_none() } : {})}
            />
          )}
          {serves && service && isService(service) ? (
            <CostAhead
              what={service}
              when={routine.when}
              limit={limit?.typed ?? null}
              onLimit={onLimit}
            />
          ) : null}
          {ready ? (
            <div className="note" style={{ marginBottom: 12 }}>
              <b>{routineSentence(routine, structure)}</b>
              <br />
              <span className="muted">
                {m.routine_next({ when: formatMoment(previewNext(routine.when).toISOString()) })}
              </span>
              {serves && service?.kind === 'act' ? <ServiceWork what={service} open /> : null}
            </div>
          ) : null}
          <div className="acts">
            <button className="btn pri" type="submit" disabled={busy || !ready}>
              <Icon name="i-check" />
              {canApply(space.role) ? m.routine_create() : m.propose_submit()}
            </button>
            <button className="btn ghost" type="button" onClick={close}>
              {m.close()}
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}
