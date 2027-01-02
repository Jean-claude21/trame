import { useEffect, useRef, useState } from 'react';
import { Icon } from '@trame/design';
import { ApiError, call, dropFile, takeMade } from '@/shared/data/api.ts';
import { canPropose } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { saveFile } from '@/shared/words/csv.ts';
import { formatSize } from '@/shared/words/format.ts';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

interface Run {
  id: string;
  name: string;
  code: string;
  state: 'next' | 'running' | 'done' | 'failed' | 'stopped';
  why: string | null;
  line: string;
  files: { id: string; name: string; size: number; ok: boolean }[];
  seconds: number;
  version: number;
}
const open = (r: Run) => r.state === 'next' || r.state === 'running';
const WHY: Record<string, () => string> = {
  time: m.computer_why_time,
  files: m.computer_why_files,
};
const lasted = (seconds: number) =>
  seconds < 60
    ? m.computer_seconds({ count: Math.max(1, seconds) })
    : m.computer_minutes({ count: Math.round(seconds / 60) });
const stateOf = (r: Run) =>
  ({
    next: m.computer_next,
    running: m.computer_running,
    done: () => m.computer_done({ time: lasted(r.seconds) }),
    failed: WHY[r.why ?? ''] ?? m.computer_why_other,
    stopped: m.computer_stopped,
  })[r.state]();

/** A program at work on the person's computer (spec 113): where it is, « stop », then its files. */
export function ComputerCard({ id }: Readonly<{ id: string }>) {
  const { space, submit, toast } = useConsole();
  const talk = useTalk();
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [late, setLate] = useState(false);
  const waited = useRef(false);

  useEffect(() => {
    const gone = new AbortController();
    void (async () => {
      let now: Run | null = null;
      let missed = 0;
      while (!gone.signal.aborted && missed < 4) {
        try {
          // Answered when it moves: one question at a time, not one a second.
          const next: Run = await call(
            'GET',
            `/v1/me/computer/runs/${id}${now ? `?since=${now.version}` : ''}`,
          );
          if (gone.signal.aborted) return;
          now = next;
          missed = 0;
          setRun(next);
          if (!open(next)) {
            if (waited.current) setLate(true);
            return;
          }
          waited.current = true;
        } catch {
          missed += 1;
          await new Promise((r) => setTimeout(r, 2000 * missed));
        }
      }
    })();
    return () => gone.abort();
  }, [id]);
  // Ended after the answer: what is said of it then is read there.
  const free = talk.work === null && talk.call === null;
  const { id: here, load } = talk;
  useEffect(() => {
    if (!late || !free) return;
    const timer = setTimeout(() => {
      setLate(false);
      if (here) void load(here);
    }, 1200);
    return () => clearTimeout(timer);
  }, [late, free, here]);

  if (!run) return null;
  async function act(what: string, work: () => Promise<void>) {
    setBusy(what);
    try {
      await work();
    } catch (error) {
      toast(error instanceof ApiError ? failure(error) : m.talk_keep_failed(), { refused: true });
    } finally {
      setBusy(null);
    }
  }
  const take = (file: Run['files'][number]) =>
    act(file.id, async () => saveFile(file.name, await takeMade(file)));
  const keep = (file: Run['files'][number]) =>
    act(file.id, async () => {
      const kept = await dropFile(space.id, await takeMade(file));
      if ('duplicate' in kept) return toast(m.toast_file_known({ name: file.name }));
      await submit(
        { ops: [{ op: 'file.add', upload: kept.upload }] },
        m.toast_file_added({ name: file.name }),
      );
    });
  const files = run.state === 'done' ? run.files.filter((f) => f.ok) : [];
  return (
    <section
      className="blk prog"
      data-state={run.state}
      aria-label={run.name}
      aria-busy={open(run)}
    >
      <header>
        <span className="lg">
          <Icon name="i-code" />
        </span>
        <span className="brow-t">
          <b>{run.name}</b>
          <small role="status">{stateOf(run)}</small>
          {open(run) && run.line ? <small className="prog-l">{run.line}</small> : null}
        </span>
        {open(run) ? (
          <button
            type="button"
            className="btn sm ghost"
            disabled={busy !== null}
            onClick={() =>
              void act('stop', async () =>
                setRun(await call<Run>('POST', `/v1/me/computer/runs/${id}/stop`)),
              )
            }
          >
            {m.work_stop()}
          </button>
        ) : null}
      </header>
      {files.length ? (
        <ul>
          {files.map((f) => (
            <li key={f.id} aria-busy={busy === f.id}>
              <span className="prog-f">
                <b>{f.name}</b>
                <small>{formatSize(f.size)}</small>
              </span>
              <span className="prog-a">
                <button
                  type="button"
                  className="btn sm"
                  disabled={busy !== null}
                  aria-label={m.computer_take({ name: f.name })}
                  onClick={() => void take(f)}
                >
                  <Icon name="i-down" />
                  {m.file_download()}
                </button>
                {canPropose(space.role) ? (
                  <button
                    type="button"
                    className="btn sm ghost"
                    disabled={busy !== null}
                    aria-label={m.computer_keep({ name: f.name })}
                    onClick={() => void keep(f)}
                  >
                    {m.computer_keep_short()}
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <details>
        <summary>{m.computer_program()}</summary>
        <pre tabIndex={0}>
          <code>{run.code}</code>
        </pre>
      </details>
    </section>
  );
}
