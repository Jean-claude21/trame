import { randomBytes } from 'node:crypto';
import { AppError, withAccount, withSystem, type Database, type Vault } from '@trame/platform';
import { IDLE_SECONDS, KEPT_DAYS, LINGER_MS, owed, type Computers } from './domain.ts';

export interface BoxDeps {
  db: Database;
  machines: Computers;
  vault: Vault;
  /** What an hour awake costs, in millionths of a dollar. */
  hourly: number;
  spend: (accountId: string, dollarsMicro: number) => Promise<void>;
  /** Left alone this long, it is put to sleep. */
  lingerMs?: number;
  onError?: (error: unknown) => void;
}
export interface Box {
  machine: string;
  sealed: string;
}
const contextOf = (accountId: string) => `computer:${accountId}`;

export const boxOf = (db: Database, accountId: string) =>
  withAccount(db, accountId, async (c) => {
    const { rows } = await c.query<Box & { usedAt: Date }>(
      'select machine, sealed, used_at as "usedAt" from computers where account_id = $1',
      [accountId],
    );
    return rows[0];
  });

/** One making at a time for each person, whoever asks first. */
const making = new Map<string, Promise<Box>>();
export function openBox(deps: BoxDeps, accountId: string): Promise<Box> {
  const now = making.get(accountId);
  if (now) return now;
  const made = (async () => {
    const kept = await boxOf(deps.db, accountId);
    if (kept) return kept;
    const secret = randomBytes(32).toString('base64url');
    const machine = await deps.machines.make({ secret, idleSeconds: IDLE_SECONDS });
    const box = { machine, sealed: deps.vault.seal(secret, contextOf(accountId)) };
    const mine = await withAccount(deps.db, accountId, (c) =>
      c.query(
        `insert into computers (account_id, machine, sealed) values ($1, $2, $3)
         on conflict (account_id) do nothing`,
        [accountId, box.machine, box.sealed],
      ),
    );
    if (mine.rowCount) return box;
    await deps.machines.erase(machine);
    return (await boxOf(deps.db, accountId))!;
  })().finally(() => making.delete(accountId));
  making.set(accountId, made);
  return made;
}

export class Silent extends Error {}
/** Asks the machine; one just made, or just woken, takes a while before its program answers. */
export async function askBox(
  deps: BoxDeps,
  accountId: string,
  box: Box,
  path: string,
  body?: unknown,
  tries = 30,
): Promise<{ status: number; body: unknown }> {
  const secret = deps.vault.open(box.sealed, contextOf(accountId));
  for (let n = 1; ; n++) {
    const r = await deps.machines
      .speak(box.machine, secret, path, body, AbortSignal.timeout(60_000))
      .catch(() => ({ status: 0, body: null }));
    if (r.status && r.status < 500) {
      if (r.status !== 404 || (await deps.machines.state(box.machine)) !== 'gone') return r;
      await forgetBox(deps.db, accountId);
      throw new Silent('gone');
    }
    if (n >= tries) throw new Silent('silent');
    await new Promise((done) => setTimeout(done, 1500));
  }
}
const forgetBox = (db: Database, accountId: string) =>
  withAccount(db, accountId, (c) =>
    c.query('delete from computers where account_id = $1', [accountId]),
  );

// Who uses it now; once nobody does, it is put to sleep a little later.
const uses = new Map<string, number>();
const sleeps = new Map<string, NodeJS.Timeout>();
/** Keeps it awake while `work` lasts, and counts that time. */
export async function awake<T>(
  deps: BoxDeps,
  accountId: string,
  box: Box,
  work: () => Promise<T>,
  /** Since when, for a work found again after a restart. */
  from = Date.now(),
): Promise<T> {
  const linger = deps.lingerMs ?? LINGER_MS;
  clearTimeout(sleeps.get(accountId));
  uses.set(accountId, (uses.get(accountId) ?? 0) + 1);
  try {
    return await work();
  } finally {
    const left = (uses.get(accountId) ?? 1) - 1;
    uses.set(accountId, left);
    await count(deps, accountId, from, Date.now() + linger).catch(deps.onError);
    if (!left) {
      uses.delete(accountId);
      const timer = setTimeout(() => {
        sleeps.delete(accountId);
        if (!uses.has(accountId)) void deps.machines.sleep(box.machine).catch(deps.onError);
      }, linger);
      timer.unref();
      sleeps.set(accountId, timer);
    }
  }
}
async function count(deps: BoxDeps, accountId: string, from: number, to: number) {
  const ms = await withAccount(deps.db, accountId, async (c) => {
    const { rows } = await c.query<{ paid: Date }>(
      'select counted_to as paid from computers where account_id = $1 for update',
      [accountId],
    );
    if (!rows[0]) return to - from;
    await c.query(
      'update computers set counted_to = greatest(counted_to, $2), used_at = now() where account_id = $1',
      [accountId, new Date(to)],
    );
    return owed(rows[0].paid.getTime(), from, to);
  });
  const cost = Math.ceil((deps.hourly * ms) / 3_600_000);
  if (cost) await deps.spend(accountId, cost);
}

/** Erases it, and every file it kept. */
export async function eraseComputer(
  deps: Pick<BoxDeps, 'db' | 'machines'>,
  accountId: string,
  /** The account goes: whatever is on its way goes too. */
  whole = false,
): Promise<void> {
  const box = await boxOf(deps.db, accountId);
  if (!box) return;
  // A program on its way would have nowhere to end.
  if (!whole && uses.has(accountId)) throw new AppError('computer_at_work', 409);
  clearTimeout(sleeps.get(accountId));
  sleeps.delete(accountId);
  await deps.machines.erase(box.machine);
  await forgetBox(deps.db, accountId);
}

/** Once a day, at a full hour: what nobody used for a month goes. */
export async function sweepComputers(deps: BoxDeps): Promise<number> {
  const old = await withSystem(deps.db, async (c) => {
    const { rows } = await c.query<{ id: string }>(
      'select account_id as id from computers where used_at < now() - make_interval(days => $1)',
      [KEPT_DAYS],
    );
    return rows;
  });
  for (const { id } of old) await eraseComputer(deps, id).catch(deps.onError);
  return old.length;
}
