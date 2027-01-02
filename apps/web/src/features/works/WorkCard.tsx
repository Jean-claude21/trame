import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { ComputerCard } from './ComputerCard.tsx';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { WaitingCall } from '@/features/connections/index.ts';
import { useTalk } from '@/shared/data/talk.ts';
import { inputLines, type ToolCall } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

type StepState = 'next' | 'running' | 'waiting' | 'unsure' | 'done' | 'partly' | 'failed';
export interface Work {
  id: string;
  spaceId: string;
  name: string;
  origin: 'chat' | 'routine';
  originId: string | null;
  state: 'running' | 'waiting' | 'done' | 'failed' | 'stopped';
  detail: string | null;
  steps: {
    name: string;
    state: StepState;
    done: number;
    of: number;
    detail: string | null;
    calls: string[];
  }[];
  /** What is about to leave, and when (spec 115). */
  leaves: { at: string; what: Record<string, unknown>[] } | null;
  endedAt: string | null;
  version: number;
}

/** Works whose end this page already took in: each is told once. */
const taken = new Set<string>();
const fresh = (w: Work) => w.endedAt !== null && Date.now() - Date.parse(w.endedAt) < 60_000;
const over = (w: Work) => ['done', 'failed', 'stopped'].includes(w.state);
const MARK: Partial<Record<StepState, IconName>> = {
  done: 'i-check',
  partly: 'i-alert',
  failed: 'i-x',
  waiting: 'i-bell',
  unsure: 'i-alert',
};
const SAID: Record<StepState, () => string> = {
  next: m.step_next,
  running: m.step_running,
  waiting: m.step_waiting,
  unsure: m.step_unsure,
  done: m.step_done,
  partly: m.step_partly,
  failed: m.step_failed,
};
const clock = (at: string) =>
  new Date(at).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
function stateOf(w: Work): string {
  const at = w.steps.find((s) => s.state !== 'done' && s.state !== 'next') ?? w.steps.find((s) => s.state === 'next'); // prettier-ignore
  const n = at ? w.steps.indexOf(at) + 1 : w.steps.length;
  if (w.state === 'done') return m.work_state_done({ count: w.steps.length });
  if (w.state === 'stopped') return m.work_state_stopped();
  if (w.state === 'failed') return w.detail === 'partly' ? m.work_state_partly() : m.work_state_failed({ n }); // prettier-ignore
  if (w.leaves) return m.work_state_soon({ time: clock(w.leaves.at) });
  if (w.state === 'waiting') return m.work_state_waiting();
  return m.work_state_running({ n, of: w.steps.length });
}
const why = (detail: string | null) =>
  detail === 'missing'
    ? m.work_why_missing()
    : detail === 'refused'
      ? m.work_why_refused()
      : detail === 'too_many'
        ? m.work_why_many()
        : detail
          ? m.work_why_other()
          : null;

/** In the conversation: once over, what it came to is read there, after the answer being written. */
export function WorkShown({ id }: Readonly<{ id: string }>) {
  const talk = useTalk();
  const [late, setLate] = useState(false);
  const free = talk.work === null && talk.call === null;
  const { id: here, load } = talk;
  useEffect(() => {
    if (!late || !free) return;
    setLate(false);
    if (here) void load(here);
  }, [late, free, here]);
  return <WorkCard id={id} onOver={() => setLate(true)} />;
}

/** A work in steps (spec 103): where it stands, what it waits for, and « Arrêter ». */
export function WorkCard({
  id,
  first,
  onOver,
}: Readonly<{ id: string; first?: Work; onOver?: () => void }>) {
  const { refresh, toast } = useConsole();
  const [work, setWork] = useState<Work | null>(first ?? null);
  const [calls, setCalls] = useState<ToolCall[]>([]);
  const [made, setMade] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ended = useRef(onOver);
  ended.current = onOver;

  useEffect(() => {
    const gone = new AbortController();
    void (async () => {
      let now: Work | null = null;
      let missed = 0;
      while (!gone.signal.aborted && missed < 4) {
        try {
          // Answered when the work moves: one question at a time, not one a second.
          const next: Work = await call(
            'GET',
            `/v1/me/works/${id}${now ? `?since=${now.version}` : ''}`,
          );
          if (gone.signal.aborted) return;
          now = next;
          missed = 0;
          setWork(next);
          if (over(next)) {
            const mark = `${id}:${next.endedAt ?? ''}`;
            if (fresh(next) && !taken.has(mark)) {
              taken.add(mark);
              ended.current?.();
            }
            return;
          }
        } catch {
          missed += 1;
          await new Promise((r) => setTimeout(r, 2000 * missed));
        }
      }
    })();
    return () => gone.abort();
  }, [id, busy]);

  // What its programs made is taken from its card (spec 113); nothing on an installation without.
  const done = work?.state === 'done';
  useEffect(() => {
    if (!done) return;
    let here = true;
    void call<{ runs: string[] }>('GET', `/v1/me/computer/works/${id}`).then(
      (r) => here && setMade(r.runs),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [id, done]);

  const asked = work?.steps.flatMap((s) => s.calls).join() ?? '';
  useEffect(() => {
    let here = true;
    if (!asked) setCalls([]);
    else
      call<{ calls: ToolCall[] }>('GET', '/v1/me/tool-calls?state=waiting')
        .then((r) => here && setCalls(r.calls.filter((c) => asked.includes(c.id))))
        .catch(() => undefined);
    return () => {
      here = false;
    };
  }, [asked]);

  if (!work) return null;
  async function decide(answer: 'go' | 'again' | 'done' | 'stop') {
    setBusy(true);
    try {
      setWork(await call<Work>('POST', `/v1/me/works/${id}/decide`, { answer }));
      if (answer === 'stop') void refresh();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const unfolded = open || !['done', 'stopped'].includes(work.state);
  const act = (answer: Parameters<typeof decide>[0], text: string, main = false) => (
    <button
      type="button"
      className={`btn sm ${main ? 'pri' : 'ghost'}`}
      disabled={busy}
      onClick={() => void decide(answer)}
    >
      {text}
    </button>
  );
  const at = work.steps.find((s) => s.state === 'failed' || s.state === 'partly');
  const many = work.steps.find((s) => s.state === 'waiting' && s.of > 1);
  return (
    <section className="blk workc" data-state={work.state} aria-label={work.name}>
      <header>
        <span className="workc-t">
          <b>{work.name}</b>
          <small role="status">{stateOf(work)}</small>
        </span>
        {over(work) ? null : act('stop', m.work_stop())}
        {['done', 'stopped'].includes(work.state) ? (
          <button
            type="button"
            className="btn sm ghost"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? m.work_hide() : m.work_steps()}
          </button>
        ) : null}
      </header>
      {unfolded ? (
        <ol>
          {work.steps.map((s, i) => (
            <li key={i} data-state={s.state}>
              <span className="workc-m">
                {MARK[s.state] ? <Icon name={MARK[s.state]!} /> : <i>{i + 1}</i>}
              </span>
              <span>
                {s.name}
                <span className="vh"> ({SAID[s.state]()})</span>
              </span>
              {s.of > 1 ? <small>{m.work_of({ done: s.done, of: s.of })}</small> : null}
            </li>
          ))}
        </ol>
      ) : null}
      {calls.map((c) => (
        <WaitingCall key={c.id} waiting={c} onDecided={() => void refresh()} />
      ))}
      {made.map((run) => (
        <ComputerCard key={run} id={run} />
      ))}
      {work.leaves ? (
        <details className="tw">
          <summary>{m.tool_what_goes()}</summary>
          {work.leaves.what.map((input, i) => (
            <dl key={i}>
              {inputLines(input).map(({ key, value }) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ))}
        </details>
      ) : null}
      {work.state === 'waiting' && work.detail !== 'call' ? (
        <div className="workc-a">
          <p>
            {work.detail === 'unsure'
              ? m.work_unsure()
              : work.detail === 'many'
                ? m.work_many({ count: many?.of ?? 0 })
                : work.detail === 'limit'
                  ? m.work_limit()
                  : work.leaves
                    ? m.work_soon({ time: clock(work.leaves.at) })
                    : m.work_ask()}
          </p>
          {work.detail === 'unsure' ? (
            <>
              {act('done', m.work_was_done(), true)}
              {act('again', m.work_redo())}
            </>
          ) : (
            act('go', work.leaves ? m.work_now() : m.work_go(), !work.leaves)
          )}
        </div>
      ) : null}
      {work.state === 'failed' ? (
        <div className="workc-a">
          <p>
            {work.detail === 'partly'
              ? m.work_why_partly()
              : (why(at?.detail ?? work.detail) ?? m.work_why_other())}
          </p>
          {act('again', m.work_again())}
        </div>
      ) : null}
    </section>
  );
}
