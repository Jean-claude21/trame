import { chargeIn, checkCredit } from '@trame/plans';
import { type Database, withAccount, withSystem, AppError } from '@trame/platform';
import type { AssistantDeps } from './turn.ts';

/** What the day has cost so far; `limited` leaves out the calls whose minutes a plan counts. */
export async function usageOf(db: Database, accountId: string) {
  return withAccount(db, accountId, async (c) => {
    const row = (
      await c.query<{ cost: string; counted: string; seconds: number }>(
        'select cost, counted_cost as counted, spoken_seconds as seconds from assistant_days where account_id = $1 and day = current_date',
        [accountId],
      )
    ).rows[0];
    const cost = Number(row?.cost ?? 0);
    return { cost, limited: cost - Number(row?.counted ?? 0), seconds: row?.seconds ?? 0 };
  });
}
export async function spend(
  db: Database,
  accountId: string,
  cost: number,
  {
    seconds = 0,
    call = 0,
    counted = false,
  }: {
    seconds?: number;
    call?: number;
    /** A plan counts these minutes: they do not touch the day's limit. */
    counted?: boolean;
  } = {},
) {
  if (cost <= 0 && seconds <= 0) return;
  await withSystem(db, async (c) => {
    if (!counted) await chargeIn(c, accountId, cost);
    await c.query(
      `insert into assistant_days (account_id, day, cost, spoken_seconds, call_seconds, counted_cost)
       values ($1, current_date, $2, $3, $4, $5)
       on conflict (account_id, day) do update set cost = assistant_days.cost + excluded.cost,
         counted_cost = assistant_days.counted_cost + excluded.counted_cost,
         spoken_seconds = assistant_days.spoken_seconds + excluded.spoken_seconds,
         call_seconds = assistant_days.call_seconds + excluded.call_seconds`,
      [
        accountId,
        Math.ceil(cost),
        Math.round(seconds),
        Math.round(call),
        counted ? Math.ceil(cost) : 0,
      ],
    );
  });
}
export async function checkLimit(
  deps: Pick<AssistantDeps, 'db' | 'dailyLimit'>,
  accountId: string,
) {
  if ((await usageOf(deps.db, accountId)).limited >= deps.dailyLimit)
    throw new AppError('assistant_day_spent', 429);
  await checkCredit(deps.db, accountId);
}

/** The month's calls in seconds, and how many the person may have (null: as many as they want). */
export async function callsOf(
  deps: Pick<AssistantDeps, 'db' | 'callSeconds'>,
  accountId: string,
): Promise<{ seconds: number; allowed: number | null }> {
  const seconds = await withAccount(deps.db, accountId, async (c) => {
    const row = await c.query<{ seconds: string }>(
      `select coalesce(sum(call_seconds), 0) as seconds from assistant_days
       where account_id = $1 and day >= date_trunc('month', current_date)`,
      [accountId],
    );
    return Number(row.rows[0]!.seconds);
  });
  const allowed = deps.callSeconds ? await deps.callSeconds(accountId, seconds) : null;
  return { seconds, allowed };
}
export const noneLeft = (calls: { seconds: number; allowed: number | null }) =>
  calls.allowed !== null && calls.seconds >= calls.allowed;
