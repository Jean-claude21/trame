import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { askBox, awake, boxOf, openBox, sweepComputers, Silent, type BoxDeps } from './box.ts';
import {
  Ask,
  BoxRun,
  LOOK_MS,
  MOST_BYTES,
  mimeOf,
  namesFor,
  over,
  READS_IN,
  runText,
  type Run,
  type RunFile,
} from './domain.ts';

export interface ComputerDeps extends BoxDeps {
  /** Says no when the credit has no more. */
  check: (accountId: string) => Promise<void>;
  publicUrl: string;
  /** A file of the person by its id: given in the conversation, or kept in the space. */
  file: (account: Account, spaceId: string, id: string) => Promise<{ name: string; bytes: Uint8Array }>; // prettier-ignore
  /** A program ended after the conversation went on. */
  told?: (run: Run, talk: string, account: Account) => Promise<void>;
  lookMs?: number;
}

interface Row extends Run {
  accountId: string;
  spaceId: string;
  talk: string | null;
  tell: boolean;
  startedAt: Date | null;
}
export interface RunView extends Omit<Run, 'said'> {
  spaceId: string;
  /** The last line it wrote. */
  line: string;
  version: number;
}
const COLUMNS = `id, account_id as "accountId", space_id as "spaceId", talk_id as talk, name, code, state, why,
  said, files, seconds, tell, started_at as "startedAt"`;

// Who watches a run is told when it moves, in memory: the database is never asked again and again.
const versions = new Map<string, number>();
const watchers = new Map<string, Set<() => void>>();
function moved(id: string) {
  versions.set(id, (versions.get(id) ?? 0) + 1);
  for (const tell of watchers.get(id) ?? []) tell();
}
const viewOf = ({ id, spaceId, name, code, state, why, said, files, seconds }: Row): RunView => ({
  ...{ id, spaceId, name, code, state, why, files, seconds },
  line: said.trim().split('\n').at(-1)?.slice(0, 200) ?? '',
  version: versions.get(id) ?? 0,
});

const rowOf = (db: Database, id: string) =>
  withSystem(
    db,
    async (c) =>
      (await c.query<Row>(`select ${COLUMNS} from computer_runs where id = $1`, [id])).rows[0],
  );
async function mineOf(db: Database, account: Account, id: string): Promise<Row> {
  const row = await rowOf(db, id);
  if (row?.accountId !== account.id) throw new AppError('run_not_found', 404);
  return row;
}

/** Writes where a run stands; one that is over stays as it ended. */
async function settle(db: Database, id: string, now: Partial<Run> & Pick<Run, 'state'>) {
  await withSystem(db, (c) =>
    c.query(
      `update computer_runs set state = $2, why = $3, said = coalesce($4, said),
         files = coalesce($5, files), seconds = coalesce($6, seconds),
         started_at = case when $2 = 'running' then coalesce(started_at, now()) else started_at end,
         ended_at = case when $2 in ('done', 'failed', 'stopped') then now() end
       where id = $1 and state in ('next', 'running')`,
      [
        id,
        now.state,
        now.why ?? null,
        now.said ?? null,
        now.files ? JSON.stringify(now.files) : null,
        now.seconds ?? null,
      ],
    ),
  );
  moved(id);
}

// ---------------------------------------------------------------- one after the other

const lines = new Map<string, Promise<void>>();
const ends = new Map<string, Promise<void>>();
/** One program at a time for each person; the next waits its turn. */
function inTurn(deps: ComputerDeps, accountId: string, id: string, work: () => Promise<void>) {
  const end = (lines.get(accountId) ?? Promise.resolve())
    .then(work)
    .catch(async (error: unknown) => {
      if (!(error instanceof Silent)) deps.onError?.(error);
      await settle(deps.db, id, { state: 'failed', why: 'silent' });
    })
    .then(() => tellLate(deps, id))
    .catch((error: unknown) => deps.onError?.(error))
    .finally(() => {
      ends.delete(id);
      if (lines.get(accountId) === end) lines.delete(accountId);
    });
  lines.set(accountId, end);
  ends.set(id, end);
}
/** Every program on its way, for the tests and a clean stop. */
export const runsIdle = async () => {
  while (ends.size) await Promise.all(ends.values());
};
async function tellLate(deps: ComputerDeps, id: string) {
  const run = await rowOf(deps.db, id);
  if (!run?.tell || !run.talk || run.state === 'stopped') return;
  const account = await accountById(deps.db, run.accountId);
  if (account) await deps.told?.(run, run.talk, account);
}

// ---------------------------------------------------------------- its end

/** What wakes each run on its way: an address that serves once. */
const calls = new Map<string, { pass: string; wake: () => void }>();
/** The computer says that it is over; nothing it says is taken from there. */
export function heardFrom(id: string, pass: string): boolean {
  const call = calls.get(id);
  const [given, good] = [Buffer.from(pass), Buffer.from(call?.pass ?? '')];
  if (!call || given.length !== good.length || !timingSafeEqual(given, good)) return false;
  call.wake();
  return true;
}

const LOOKS = [2000, 5000, 15_000];
/** Waits for the end of a program on its way: told by the computer, or seen on it. */
async function follow(
  deps: ComputerDeps,
  run: Row,
  box: { machine: string; sealed: string },
  pass: string,
  seconds: number,
) {
  // The check of its files, and some air.
  const late = Date.now() + (seconds + 180) * 1000;
  let told = false;
  let wake = () => undefined as void;
  calls.set(run.id, {
    pass,
    wake: () => {
      told = true;
      wake();
    },
  });
  try {
    for (let n = 0; ; n++) {
      if (!told)
        await new Promise<void>((done) => {
          const timer = setTimeout(done, deps.lookMs ?? LOOKS[n] ?? LOOK_MS);
          wake = () => {
            clearTimeout(timer);
            done();
          };
        });
      calls.delete(run.id);
      const answer = await askBox(deps, run.accountId, box, `/run?id=${run.id}`);
      const now = BoxRun.safeParse(answer.body).data;
      if (!now) return settle(deps.db, run.id, { state: 'failed', why: 'lost' });
      if (now.state !== 'running') {
        const files: RunFile[] = now.files.map((f) => ({ ...f, id: randomUUID() }));
        return settle(deps.db, run.id, { ...now, files });
      }
      if (Date.now() > late) {
        await askBox(deps, run.accountId, box, '/stop', { id: run.id });
        return settle(deps.db, run.id, { state: 'failed', why: 'time' });
      }
      if (now.said !== run.said) {
        run.said = now.said;
        await settle(deps.db, run.id, { state: 'running', said: now.said, seconds: now.seconds });
      }
      // Called too early, or by a call of before: it is looked at again.
      told = false;
      calls.set(run.id, {
        pass,
        wake: () => {
          told = true;
          wake();
        },
      });
    }
  } finally {
    calls.delete(run.id);
  }
}

// ---------------------------------------------------------------- asking

export interface Where {
  spaceId: string;
  /** The conversation it is asked in. */
  talk?: string | undefined;
  /** The work in steps it is done for. */
  work?: string | undefined;
  /** Told its id as soon as it is written down, so that its card shows. */
  started?: (id: string) => void;
  /** How long to wait for its end before going on without it; left out, to the end. */
  patienceMs?: number;
}

/**
 * Runs a program on the person's computer. Comes back at its end, or once patience is over: it then
 * goes on, and its end is told in the conversation.
 */
export async function compute(
  deps: ComputerDeps,
  account: Account,
  input: unknown,
  where: Where,
): Promise<{ run: RunView | null; text: string }> {
  // One of before, read again.
  const before = (input as { run?: unknown } | null)?.run;
  if (typeof before === 'string') {
    const run = await mineOf(deps.db, account, before);
    return { run: null, text: runText(run) };
  }
  const parsed = Ask.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      run: null,
      text: `Refused: computer_ask. ${issue?.path.join('.')} ${issue?.message ?? ''}`,
    };
  }
  const ask = parsed.data;
  await requireRole(deps.db, account.id, where.spaceId, 'read');
  await deps.check(account.id);
  // Forgotten files are said before anything runs.
  if (!ask.files.length && READS_IN.test(ask.code))
    return {
      run: null,
      text: 'Refused: computer_files. The program reads in/, which would be empty: give files, by their ids.',
    };
  const found: { name: string; bytes: Uint8Array }[] = [];
  for (const { id } of ask.files)
    found.push(
      (await takeFile(deps, account, id)) ?? (await deps.file(account, where.spaceId, id)),
    );
  if (found.reduce((n, f) => n + f.bytes.length, 0) > MOST_BYTES)
    return {
      run: null,
      text: `Refused: computer_files. Together the files are over ${MOST_BYTES / 1_000_000} MB: give fewer at once.`,
    };
  const names = namesFor(found.map((f, i) => ({ name: f.name, as: ask.files[i]!.as })));
  const id = randomUUID();
  await withSystem(deps.db, (c) =>
    c.query(
      `insert into computer_runs (id, account_id, space_id, talk_id, work_id, name, code)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, account.id, where.spaceId, where.talk ?? null, where.work ?? null, ask.name, ask.code],
    ),
  );
  where.started?.(id);
  inTurn(deps, account.id, id, async () => {
    // Stopped while it waited its turn.
    const run = await rowOf(deps.db, id);
    if (run?.state !== 'next') return;
    await settle(deps.db, id, { state: 'running' });
    const box = await openBox(deps, account.id);
    await awake(deps, account.id, box, async () => {
      const pass = randomBytes(24).toString('base64url');
      const sent = await askBox(deps, account.id, box, '/run', {
        id,
        code: ask.code,
        files: found.map((f, i) => ({
          name: names[i],
          base64: Buffer.from(f.bytes).toString('base64'),
        })),
        data: ask.data ?? null,
        gives: ask.gives,
        seconds: ask.seconds,
        tell: `${deps.publicUrl}/v1/computer/told/${id}?pass=${pass}`,
      });
      if (sent.status !== 200) throw new Silent(String(sent.status));
      // Stopped while it was being sent.
      if ((await rowOf(deps.db, id))?.state === 'stopped')
        return void (await askBox(deps, account.id, box, '/stop', { id }));
      await follow(deps, run, box, pass, ask.seconds);
    });
  });
  const ended = ends.get(id);
  if (where.patienceMs === undefined) await ended;
  else {
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([ended, new Promise((done) => (timer = setTimeout(done, where.patienceMs)))]); // prettier-ignore
    clearTimeout(timer);
  }
  // Decided in one gesture with its state: an end is told once, here or there.
  await withSystem(deps.db, (c) =>
    c.query(
      `update computer_runs set tell = true where id = $1 and talk_id is not null and state in ('next', 'running')`,
      [id],
    ),
  );
  const run = (await rowOf(deps.db, id))!;
  const held = run.state === 'failed' ? `\nin/ held: ${names.join(', ') || 'nothing'}.` : '';
  return { run: viewOf(run), text: runText(run) + held };
}

/** A run as its card shows it; with `since`, once it has moved, or after a while. */
export async function readRun(
  db: Database,
  account: Account,
  id: string,
  since?: number,
  patience = 25_000,
): Promise<RunView> {
  const now = viewOf(await mineOf(db, account, id));
  if (since === undefined || now.version !== since || over(now.state)) return now;
  await new Promise<void>((done) => {
    const mine = watchers.get(id) ?? new Set();
    const end = () => {
      clearTimeout(timer);
      mine.delete(end);
      if (!mine.size) watchers.delete(id);
      done();
    };
    const timer = setTimeout(end, patience);
    mine.add(end);
    watchers.set(id, mine);
    if ((versions.get(id) ?? 0) !== since) end();
  });
  return viewOf(await mineOf(db, account, id));
}

/** What the steps of a work made, in order: its files are taken from its card. */
export async function madeFor(db: Database, account: Account, work: string): Promise<string[]> {
  return withAccount(db, account.id, async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `select id from computer_runs where account_id = $1 and work_id = $2 and state = 'done'
         and files <> '[]' order by created_at limit 30`,
      [account.id, work],
    );
    return rows.map((r) => r.id);
  });
}

/** The person's « stop »: the program is ended, and nothing is made. */
export async function stopRun(deps: ComputerDeps, account: Account, id: string): Promise<RunView> {
  const run = await mineOf(deps.db, account, id);
  if (over(run.state)) throw new AppError('run_over', 409);
  await settle(deps.db, id, { state: 'stopped' });
  if (run.state === 'running') {
    const box = await boxOf(deps.db, account.id);
    if (box)
      await askBox(deps, account.id, box, '/stop', { id }, 2).catch((error: unknown) =>
        deps.onError?.(error),
      );
    calls.get(id)?.wake();
  }
  return viewOf(await mineOf(deps.db, account, id));
}

/** A file a run made, fetched from the computer; null when no run of theirs made it. */
export async function takeFile(
  deps: ComputerDeps,
  account: Account,
  fileId: string,
): Promise<{ name: string; mime: string; bytes: Uint8Array } | null> {
  const made = await withAccount(deps.db, account.id, async (c) => {
    const { rows } = await c.query<{ id: string; files: RunFile[] }>(
      `select id, files from computer_runs where account_id = $1 and state = 'done'
         and files @> jsonb_build_array(jsonb_build_object('id', $2::text))`,
      [account.id, fileId],
    );
    const file = rows[0]?.files.find((f) => f.id === fileId);
    return file ? { run: rows[0]!.id, file } : null;
  });
  if (!made) return null;
  const box = await boxOf(deps.db, account.id);
  if (!box) throw new AppError('computer_file_gone', 410);
  const { name } = made.file;
  const answer = await awake(deps, account.id, box, () =>
    askBox(deps, account.id, box, `/file?id=${made.run}&name=${encodeURIComponent(name)}`),
  ).catch(() => {
    throw new AppError('computer_silent', 502);
  });
  const { base64 } = (answer.body ?? {}) as { base64?: string };
  if (answer.status !== 200 || base64 === undefined) throw new AppError('computer_file_gone', 410);
  return { name, mime: mimeOf(name), bytes: new Uint8Array(Buffer.from(base64, 'base64')) };
}

// ---------------------------------------------------------------- once at start

/** What was on its way when Trame stopped: followed to its end on the computer, which went on. */
export async function followOpen(deps: ComputerDeps): Promise<void> {
  const open = await withSystem(deps.db, async (c) => {
    // Never sent, its files were only in memory.
    await c.query(
      `update computer_runs set state = 'failed', why = 'lost', ended_at = now() where state = 'next'`,
    );
    const { rows } = await c.query<Row>(
      `update computer_runs set tell = talk_id is not null where state = 'running' returning ${COLUMNS}`,
    );
    return rows;
  });
  for (const run of open)
    inTurn(deps, run.accountId, run.id, async () => {
      const box = await boxOf(deps.db, run.accountId);
      if (!box) return settle(deps.db, run.id, { state: 'failed', why: 'lost' });
      await awake(
        deps,
        run.accountId,
        box,
        // The address it was given is forgotten: it is looked at instead.
        () => follow(deps, run, box, randomBytes(24).toString('base64url'), 900),
        run.startedAt?.getTime(),
      );
    });
}
export async function startRuns(deps: ComputerDeps): Promise<() => void> {
  await followOpen(deps);
  let timer: NodeJS.Timeout;
  const next = () => {
    const at = new Date();
    at.setUTCHours(24 + 3, 0, 0, 0);
    timer = setTimeout(() => {
      void sweepComputers(deps).catch(deps.onError);
      next();
    }, at.getTime() - Date.now());
    timer.unref();
  };
  next();
  return () => clearTimeout(timer);
}
