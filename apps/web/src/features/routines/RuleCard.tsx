import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import type { Condition, Where } from '@trame/contracts';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { Field, Structure } from '@/shared/data/shapes.ts';
import type { Routine, RoutineWhat } from '@/shared/data/routineShapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { formatMoment } from '@/shared/words/routines.ts';
import { opName, spanName } from '@/features/views/index.ts';
import * as m from '@/paraglide/messages.js';

type Rule = Routine & { what: Extract<RoutineWhat, { kind: 'rule' }> };
type Level = Rule['what']['level'];
/** A button waits for a hand: nothing of the past to try it on (spec 111). */
export const isPress = (r: Routine) => r.when.kind === 'event' && r.when.on === 'press';
export const isRule = (r: Routine): r is Rule => r.what.kind === 'rule';

export interface Trial {
  days: number;
  seen: number;
  found: number;
  cases: { title: string; at: string; verdict: 'yes' | 'no' | 'unsure' | null }[];
  steps: { name: string; does: 'reads' | 'writes' | 'sends' }[];
  at: string;
}
export interface Held {
  id: string;
  routineId: string;
  title: string;
  why: 'unsure' | 'many' | 'limit';
  at: string;
}

const LEVEL: Record<Level, { name: () => string; says: () => string }> = {
  propose: { name: m.rule_level_propose, says: m.rule_level_propose_says },
  ask: { name: m.rule_level_ask, says: m.rule_level_ask_says },
  alone: { name: m.rule_level_alone, says: m.rule_level_alone_says },
};
const DOES = { reads: m.rule_does_reads, writes: m.rule_does_writes, sends: m.rule_does_sends };
const WHY = { unsure: m.rule_held_unsure, many: m.rule_held_many, limit: m.rule_held_limit };
const VERDICT = { yes: m.rule_verdict_yes, no: m.rule_verdict_no, unsure: m.rule_verdict_unsure };
const PART: Record<string, () => string> = {
  from: m.rule_part_from,
  name: m.rule_part_name,
  subject: m.rule_part_subject,
  summary: m.rule_part_summary,
  date: m.rule_part_date,
  waits: m.rule_part_waits,
  added_on: m.rule_part_added_on,
  changed_on: m.rule_part_changed_on,
};

/** « il y a 7 jours » for a day counted from today; any other value as it is. */
function valueText(value: Condition['value'], op: Condition['op']): string {
  if (value === undefined) return '';
  if (Array.isArray(value)) return value.join(', ');
  if (op === 'during') return spanName(String(value));
  const moving = /^\{today(?:([+-])(\d+))?\}$/.exec(String(value));
  if (!moving) return String(value);
  const n = Number(moving[2] ?? 0);
  if (!n) return m.span_today();
  return moving[1] === '-' ? m.rule_days_ago({ count: n }) : m.rule_days_ahead({ count: n });
}
function conditions(where: Where | undefined, fields: Field[]): string[] {
  return (where?.rules ?? []).map((rule) =>
    'rules' in rule
      ? conditions(rule, fields).join(rule.match === 'any' ? ` ${m.rule_or()} ` : `, `)
      : [
          fields.find((f) => f.key === rule.field)?.label ?? PART[rule.field]?.() ?? rule.field,
          opName(fields.find((f) => f.key === rule.field)?.kind ?? (/date|_on$/.test(rule.field) ? 'date' : 'text'), rule.op), // prettier-ignore
          valueText(rule.value, rule.op),
        ]
          .filter(Boolean)
          .join(' '),
  );
}
const fieldsFor = (r: Rule, structure: Structure): Field[] => {
  const type = r.when.kind === 'event' ? r.when.type : r.what.of;
  return structure.types.find((t) => t.id === type)?.fields ?? [];
};

/** What a rule holds for the person's word: one answer for all, or one by one. */
export function HeldCases({
  routine,
  name,
  held,
}: Readonly<{ routine: string; name?: string; held: Held[] }>) {
  const { space, toast } = useConsole();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!held.length) return null;
  const answer = async (go: boolean, events?: string[]) => {
    setBusy(true);
    try {
      await call('POST', `/v1/spaces/${space.id}/routines/${routine}/held`, {
        answer: go ? 'go' : 'leave',
        ...(events ? { events } : {}),
      });
      toast(go ? m.rule_held_going() : m.rule_held_gone());
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="held" aria-label={name ?? m.rule_held({ count: held.length })}>
      <header>
        <b>{name ?? m.rule_held({ count: held.length })}</b>
        <small>
          {name ? `${m.rule_held({ count: held.length })}. ` : ''}
          {WHY[held[0]!.why]()}
        </small>
      </header>
      <ul>
        {held.slice(0, 5).map((h) => (
          <li key={h.id}>
            <span>{h.title || formatMoment(h.at)}</span>
            {held.length > 1 ? (
              <button className="btn sm" type="button" disabled={busy} onClick={() => void answer(true, [h.id])}>{m.rule_held_one()}</button> // prettier-ignore
            ) : null}
          </li>
        ))}
        {held.length > 5 ? (
          <li className="more">{m.rule_more({ count: held.length - 5 })}</li>
        ) : null}
      </ul>
      <div className="held-a">
        <button
          className="btn sm pri"
          type="button"
          disabled={busy}
          onClick={() => void answer(true)}
        >
          {held.length > 1 ? m.rule_held_all({ count: held.length }) : m.rule_held_one()}
        </button>
        <button className="btn sm" type="button" disabled={busy} onClick={() => void answer(false)}>
          {m.rule_held_leave()}
        </button>
      </div>
    </section>
  );
}

function Found({ trial }: Readonly<{ trial: Trial }>) {
  return (
    <div className="trial" role="status">
      <b>
        {trial.days
          ? m.rule_trial_found({ count: trial.found })
          : m.rule_trial_now({ count: trial.found })}
      </b>
      <small>{m.rule_trial_seen({ count: trial.seen })}</small>
      {trial.cases.length ? (
        <ul>
          {trial.cases.slice(0, 5).map((c, i) => (
            <li key={i}>
              <span>{c.title || formatMoment(c.at)}</span>
              {c.verdict ? <em data-verdict={c.verdict}>{VERDICT[c.verdict]()}</em> : null}
            </li>
          ))}
          {trial.found > 5 ? (
            <li className="more">{m.rule_more({ count: trial.found - 5 })}</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

/** A routine made of rules, read as it works: when, if, do, and how far it may go (spec 104). */
export function RuleCard({
  routine: r,
  held,
  mine,
}: Readonly<{ routine: Rule; held: Held[]; mine: boolean }>) {
  const { space, structure, submit, toast } = useConsole();
  const router = useRouter();
  const [trial, setTrial] = useState<Trial | null>((r.tried as Trial | null) ?? null);
  const [trying, setTrying] = useState(false);
  const [open, setOpen] = useState(r.paused);
  const { where, judged } = r.what.if;
  const press = isPress(r);
  const exact = conditions(where, fieldsFor(r, structure));
  const change = async (values: object, done: string) => {
    if (await submit({ ops: [{ op: 'routine.update', routine: r.id, values }] }, done))
      await router.invalidate();
  };
  const attempt = async () => {
    setTrying(true);
    try {
      setTrial(await call<Trial>('POST', `/v1/spaces/${space.id}/routines/${r.id}/try`));
      await router.invalidate();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setTrying(false);
    }
  };
  const does = (name: string) => trial?.steps.find((s) => s.name === name)?.does;
  return (
    <div className="rule">
      {mine ? <HeldCases routine={r.id} held={held} /> : null}
      {mine && (r.trust ?? 0) >= 10 && r.what.level !== 'alone' ? (
        <div className="rule-offer">
          <p>{m.rule_trusted()}</p>
          <button
            className="btn sm"
            type="button"
            onClick={() => void change({ what: { ...r.what, level: 'alone' } }, m.toast_saved())}
          >
            {m.rule_trust()}
          </button>{' '}
          {/* prettier-ignore */}
        </div>
      ) : null}
      <button className="rule-t" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? m.rule_hide() : m.rule_show()}
        <Icon name="i-down" />
      </button>
      {open ? (
        <>
          <dl>
            {exact.length || judged ? (
              <div>
                <dt>{m.rule_if()}</dt>
                <dd>
                  <ul>
                    {exact.map((text, i) => (
                      <li key={text}>
                        <span>{i && where?.match === 'any' ? `${m.rule_or()} ${text}` : text}</span>
                        <em>{m.rule_exact()}</em>
                      </li>
                    ))}
                    {judged ? (
                      <li>
                        <span>{judged}</span>
                        <em>{m.rule_judged()}</em>
                      </li>
                    ) : null}
                  </ul>
                </dd>
              </div>
            ) : r.when.kind === 'event' && (r.when.on === 'mail' || r.when.on === 'entry') ? (
              <div>
                <dt>{m.rule_if()}</dt>
                <dd>{r.when.on === 'mail' ? m.rule_every_mail() : m.rule_every_entry()}</dd>
              </div>
            ) : null}
            <div>
              <dt>{m.rule_do()}</dt>
              <dd>
                <ol>
                  {r.what.steps.map((s, i) => (
                    <li key={i}>
                      <span>{s.name}</span>
                      {does(s.name) ? (
                        <em data-does={does(s.name)}>{DOES[does(s.name)!]()}</em>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </dd>
            </div>
            <div>
              <dt>{m.rule_level()}</dt>
              <dd>
                <div className="seg rule-seg" role="group" aria-label={m.rule_level()}>
                  {(Object.keys(LEVEL) as Level[]).map((level) => (
                    <button
                      key={level}
                      type="button"
                      className={r.what.level === level ? 'on' : ''}
                      aria-pressed={r.what.level === level}
                      disabled={!mine}
                      onClick={() => void change({ what: { ...r.what, level } }, m.toast_saved())}
                    >
                      {LEVEL[level].name()}
                    </button>
                  ))}
                </div>
                <small>
                  {LEVEL[r.what.level].says()} {m.rule_per_day({ count: r.what.perDay })}
                </small>{' '}
                {/* prettier-ignore */}
              </dd>
            </div>
          </dl>
          {trial ? <Found trial={trial} /> : null}
          {mine ? (
            <div className="rule-a">
              {(trial || press) && r.paused ? (
                <button className="btn sm pri" type="button" onClick={() => void change({ paused: false }, m.toast_routine_resumed())}>{m.rule_turn_on()}</button> // prettier-ignore
              ) : null}
              {press ? null : (
                <button
                  className={`btn sm${trial || !r.paused ? '' : ' pri'}`}
                  type="button"
                  disabled={trying}
                  onClick={() => void attempt()}
                >
                  {trying ? m.rule_trying() : trial ? m.rule_try_again() : m.rule_try()}
                </button>
              )}
              {trial || press ? null : <small>{m.rule_try_says()}</small>}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
