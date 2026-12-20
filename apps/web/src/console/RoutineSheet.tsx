import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { canApply, type RoutineInput } from './api.ts';
import { useConsole } from './context.tsx';
import { SheetHead, useClose } from './EntrySheet.tsx';
import {
  formatMoment,
  HOURS,
  hourText,
  myTimeZone,
  previewNext,
  routineSentence,
  WEEKDAY,
} from './routines.ts';
import * as m from '@/paraglide/messages.js';

type When = 'daily' | 'weekly' | 'deadline';

/** « Nouvelle routine » (mockup `routine` sheet): quand → quoi → où, a sentence and its next time. */
export function RoutineSheet() {
  const { space, structure, submit } = useConsole();
  const close = useClose();
  const router = useRouter();
  const dated = structure.types.flatMap((t) =>
    t.fields.filter((f) => f.kind === 'date').map((f) => ({ type: t, field: f })),
  );
  const [when, setWhen] = useState<When>('daily');
  const [day, setDay] = useState(0);
  const [hour, setHour] = useState(7);
  const [target, setTarget] = useState(dated[0] ? `${dated[0].type.id}:${dated[0].field.key}` : '');
  const [days, setDays] = useState('30, 0');
  const [what, setWhat] = useState<'brief' | 'remind'>('remind');
  const [text, setText] = useState('');
  const [where, setWhere] = useState<'email' | 'chat'>('email');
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
  const routine: RoutineInput = {
    when:
      when === 'daily'
        ? { kind: 'daily', hour }
        : when === 'weekly'
          ? { kind: 'weekly', day, hour }
          : { kind: 'deadline', type: typeId ?? '', field: field ?? '', days: dayList, hour },
    what:
      when !== 'deadline' && what === 'brief'
        ? { kind: 'brief' }
        : { kind: 'remind', text: remindText },
    where,
    timeZone: myTimeZone(),
  };
  const ready =
    (routine.what.kind === 'brief' || remindText.length > 0) &&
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
              <option value="daily">{m.routine_when_daily()}</option>
              <option value="weekly">{m.routine_when_weekly()}</option>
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
          <label className="field">
            <span>{m.routine_hour()}</span>
            <select
              className="finp"
              value={hour}
              onChange={(e) => setHour(Number(e.target.value))}
              style={{ maxWidth: 120 }}
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {hourText(h)}
                </option>
              ))}
            </select>
          </label>
          {when !== 'deadline' ? (
            <label className="field">
              <span>{m.routine_what()}</span>
              <select
                className="finp"
                value={what}
                onChange={(e) => setWhat(e.target.value as 'brief' | 'remind')}
              >
                <option value="remind">{m.routine_what_remind()}</option>
                <option value="brief">{m.routine_what_brief()}</option>
              </select>
            </label>
          ) : null}
          {when === 'deadline' || what === 'remind' ? (
            <label className="field">
              <span>{m.routine_text()}</span>
              <input
                className="finp"
                maxLength={400}
                value={text}
                placeholder={when === 'deadline' ? remindText : ''}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
          ) : (
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
              {m.routine_brief_explained()}
            </p>
          )}
          <label className="field">
            <span>{m.routine_where()}</span>
            <select
              className="finp"
              value={where}
              onChange={(e) => setWhere(e.target.value as 'email' | 'chat')}
            >
              <option value="email">{m.routine_where_email()}</option>
              <option value="chat">{m.routine_where_chat()}</option>
            </select>
          </label>
          {ready ? (
            <div className="note" style={{ marginBottom: 12 }}>
              <b>{routineSentence(routine, structure)}</b>
              <br />
              <span className="muted">
                {m.routine_next({ when: formatMoment(previewNext(routine.when).toISOString()) })}
              </span>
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
