import { randomBytes } from 'node:crypto';
import { AppError, withAccount, withSystem, type Database, type Vault } from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  AGAIN,
  awakeUntil,
  BoxState,
  compared,
  Gesture,
  HELD_MS,
  hostOf,
  IDLE_SECONDS,
  KEPT_DAYS,
  notThereYet,
  pageText,
  readAnswer,
  SitePatch,
  under,
  VIEW_SECONDS,
  WAITS_MS,
  waitText,
  type Machines,
  type Seen,
} from './domain.ts';

export interface BrowserDeps {
  db: Database;
  machines: Machines;
  vault: Vault;
  /** What an hour awake costs, in millionths of a dollar. */
  hourly: number;
  /** Says no when the credit has no more. */
  check: (accountId: string) => Promise<void>;
  spend: (accountId: string, dollarsMicro: number) => Promise<void>;
  /** Signs what opens the live view. */
  pass: (pass: { until: number; touch: boolean }, secret: string) => string;
  onError?: (error: unknown) => void;
}

interface Row {
  machine: string;
  sealed: string;
  who: 'trame' | 'person';
  heldBy: string | null;
  heldUntil: Date | null;
  countedTo: Date;
  usedAt: Date;
}
/** Who holds a page left open for the person. */
const PERSON = 'person';
const contextOf = (accountId: string) => `browser:${accountId}`;
const COLUMNS = `machine, sealed, who, held_by as "heldBy", held_until as "heldUntil",
  counted_to as "countedTo", used_at as "usedAt"`;

const rowOf = (db: Database, accountId: string) =>
  withAccount(db, accountId, async (c) => {
    const rows = await c.query<Row>(`select ${COLUMNS} from browsers where account_id = $1`, [
      accountId,
    ]);
    return rows.rows[0];
  });

/** One making at a time for each person, whoever asks first. */
const making = new Map<string, Promise<Row>>();
function machineOf(deps: BrowserDeps, accountId: string): Promise<Row> {
  const now = making.get(accountId);
  if (now) return now;
  const made = (async () => {
    const kept = await rowOf(deps.db, accountId);
    if (kept) return kept;
    const secret = randomBytes(32).toString('base64url');
    const machine = await deps.machines.make({
      secret,
      idleSeconds: IDLE_SECONDS,
    });
    const row = await withAccount(deps.db, accountId, async (c) => {
      const rows = await c.query<Row>(
        `insert into browsers (account_id, machine, sealed) values ($1, $2, $3)
         on conflict (account_id) do nothing returning ${COLUMNS}`,
        [accountId, machine, deps.vault.seal(secret, contextOf(accountId))],
      );
      return rows.rows[0];
    });
    if (row) return row;
    await deps.machines.erase(machine);
    return (await rowOf(deps.db, accountId))!;
  })().finally(() => making.delete(accountId));
  making.set(accountId, made);
  return made;
}

/** Counts the time awake before it is spent, up to when the machine sleeps by itself. */
async function awake(deps: BrowserDeps, accountId: string, seconds: number, by?: string) {
  const ms = await withAccount(deps.db, accountId, async (c) => {
    const { rows } = await c.query<{ paid: Date }>(
      'select counted_to as paid from browsers where account_id = $1 for update',
      [accountId],
    );
    const next = awakeUntil(rows[0]!.paid, Date.now(), seconds);
    await c.query(
      `update browsers set counted_to = $2, used_at = now(), held_by = coalesce($3, held_by),
         held_until = case when $3::text is null then held_until else $4::timestamptz end
       where account_id = $1`,
      [accountId, new Date(next.to), by ?? null, new Date(Date.now() + HELD_MS)],
    );
    return next.ms;
  });
  const cost = Math.ceil((deps.hourly * ms) / 3_600_000);
  if (cost) await deps.spend(accountId, cost);
}

async function ask(
  deps: BrowserDeps,
  accountId: string,
  row: Row,
  path: string,
  body?: unknown,
): Promise<unknown> {
  const secret = deps.vault.open(row.sealed, contextOf(accountId));
  // A machine just made, or just woken, takes a few seconds before its program answers.
  for (let n = 0; ; n++) {
    const r = await deps.machines
      .speak(row.machine, secret, path, body, AbortSignal.timeout(60_000))
      .catch(() => ({ status: 0, body: null }));
    if (r.status === 200) return r.body;
    if (n >= 12 || ![0, 502, 503, 504].includes(r.status)) {
      if ((await deps.machines.state(row.machine).catch(() => 'awake')) === 'gone')
        await forgetMachine(deps.db, accountId);
      throw new AppError('browser_silent', 502);
    }
    await new Promise((done) => setTimeout(done, 1500));
  }
}
/** The machine is no more: what was signed in there is not either. */
const forgetMachine = (db: Database, accountId: string) =>
  withAccount(db, accountId, async (c) => {
    await c.query('delete from browser_sites where account_id = $1', [accountId]);
    await c.query('delete from browsers where account_id = $1', [accountId]);
  });

export interface Site {
  host: string;
  signedAt: string;
  usedAt: string;
  paused: boolean;
  asked: boolean;
}
const sitesOf = (db: Database, accountId: string) =>
  withAccount(db, accountId, async (c) => {
    const rows = await c.query<Site>(
      `select host, signed_at as "signedAt", used_at as "usedAt", paused, asked
       from browser_sites where account_id = $1 order by used_at desc, host`,
      [accountId],
    );
    return rows.rows;
  });

/** What the person's browser is, read here alone: the machine is not woken to say it. */
export async function readBrowser(db: Database, account: Account) {
  const row = await rowOf(db, account.id);
  return {
    made: Boolean(row),
    who: row?.who ?? 'trame',
    usedAt: row?.usedAt ?? null,
    sites: await sitesOf(db, account.id),
  };
}

/** One gesture of Trame in the person's browser. `alone`: nobody asked for it just now. */
export async function browse(
  deps: BrowserDeps,
  account: Account,
  input: unknown,
  { by, alone = false }: { by: string; alone?: boolean },
): Promise<{ text: string; seen: Seen | null }> {
  const parsed = Gesture.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      text: `Refused: browser_gesture. ${issue?.path.join('.')} ${issue?.message ?? ''}`,
      seen: null,
    };
  }
  const gesture = parsed.data;
  if (gesture.do === 'compare')
    return {
      text: gesture.offers
        ? compared(gesture.offers)
        : 'Refused: browser_gesture. offers is missing',
      seen: null,
    };
  const host = gesture.url ? hostOf(gesture.url) : '';
  const sites = await sitesOf(deps.db, account.id);
  if (host) {
    const rule = sites.find((s) => under(host, s.host));
    if (rule?.paused)
      return {
        text: `Refused: site_paused. They paused ${rule.host} in their settings, Accounts. Say so.`,
        seen: null,
      };
    if (rule?.asked && alone)
      return {
        text: `Refused: site_asked. ${rule.host} opens only when they ask for it themselves. Say so.`,
        seen: null,
      };
  }
  await deps.check(account.id);
  // No machine could be made: the rest of the answer goes on without it (spec 125).
  const row = await machineOf(deps, account.id).catch((error: unknown) => {
    deps.onError?.(error);
    return null;
  });
  if (!row)
    return {
      text: 'Refused: browser_down. The browser cannot be opened for now: nothing was read there. Say so, and answer another way if one exists (search_web, read a page), naming what you used.',
      seen: null,
    };
  if (row.who === 'person')
    return { text: waitText('hand'), seen: { at: '', title: '', wait: 'hand' } };
  const held = row.heldBy && row.heldBy !== by && Number(row.heldUntil) > Date.now();
  if (held && (alone || row.heldBy !== PERSON))
    return {
      text: 'Refused: browser_busy. Another work of theirs has the browser. Say it, and try again later.',
      seen: null,
    };
  await awake(deps, account.id, IDLE_SECONDS, by);
  if (gesture.do === 'hand') {
    const state = BoxState.safeParse(await ask(deps, account.id, row, '/state')).data;
    return {
      text: waitText('asked'),
      seen: { at: state?.at ?? '', title: state?.title ?? '', wait: 'asked' },
    };
  }
  let answer = readAnswer(await ask(deps, account.id, row, '/do', gesture));
  // A machine just made answers before its network does: the page is opened again (spec 127).
  for (let n = 0; n < AGAIN && gesture.do === 'open' && notThereYet(answer); n++) {
    await new Promise((done) => setTimeout(done, 1500));
    answer = readAnswer(await ask(deps, account.id, row, '/do', gesture));
  }
  // The page may have led elsewhere: a paused site is not read by a detour.
  if (answer?.ok) {
    const there = hostOf(answer.at);
    const rule = sites.find((s) => under(there, s.host));
    if (rule?.paused || (rule?.asked && alone)) {
      await ask(deps, account.id, row, '/do', { do: 'back' }).catch(() => null);
      return {
        text: `Refused: site_paused. The page led to ${rule.host}, not open to you.`,
        seen: null,
      };
    }
    if (rule)
      await withAccount(deps.db, account.id, (c) =>
        c.query('update browser_sites set used_at = now() where account_id = $1 and host = $2', [
          account.id,
          rule.host,
        ]),
      );
  }
  return {
    text: pageText(answer),
    seen: !answer
      ? null
      : answer.ok
        ? { at: answer.at, title: answer.title, wait: null }
        : answer.need === 'person'
          ? { at: answer.at, title: answer.title, wait: answer.why }
          : null,
  };
}

/**
 * A work is over: the browser is free for the next one. Left open for the person's hand, it stays
 * theirs a while: what runs alone does not take the page away, what they ask themselves does.
 */
export async function letGo(
  db: Database,
  account: Account,
  by: string,
  waits = false,
): Promise<void> {
  await withAccount(db, account.id, (c) =>
    c.query(
      `update browsers set held_by = $3, held_until = $4
       where account_id = $1 and held_by = $2`,
      [account.id, by, waits ? PERSON : null, waits ? new Date(Date.now() + WAITS_MS) : null],
    ),
  );
}

/** Opens the live view for the person's own screen; `touch` lets them take the hand. */
export async function openView(deps: BrowserDeps, account: Account) {
  await deps.check(account.id);
  const row = await machineOf(deps, account.id);
  await awake(deps, account.id, VIEW_SECONDS);
  // Wakes it, and says where it stands.
  const state = BoxState.parse(await ask(deps, account.id, row, '/state'));
  const until = Date.now() + VIEW_SECONDS * 1000;
  const address = await deps.machines.viewAddress(row.machine, VIEW_SECONDS + 60);
  const pass = deps.pass(
    { until, touch: true },
    deps.vault.open(row.sealed, contextOf(account.id)),
  );
  return {
    address: `${address}?pass=${pass}`,
    until,
    who: state.who,
    at: state.at,
    title: state.title,
  };
}

/** The person has, or gives back, the hand: kept here so that nobody is asked while they have it. */
export async function setHand(deps: BrowserDeps, account: Account, who: 'trame' | 'person') {
  const row = await rowOf(deps.db, account.id);
  if (!row) throw new AppError('browser_none', 404);
  await awake(deps, account.id, VIEW_SECONDS);
  // The screen that holds it says « person » to the machine itself: here it is only written down.
  const state = BoxState.parse(
    await ask(
      deps,
      account.id,
      row,
      who === 'trame' ? '/hand' : '/state',
      who === 'trame' ? { who } : undefined,
    ),
  );
  await withAccount(deps.db, account.id, async (c) => {
    await c.query('update browsers set who = $2 where account_id = $1', [account.id, who]);
    for (const host of state.signed)
      await c.query(
        `insert into browser_sites (account_id, host) values ($1, $2)
         on conflict (account_id, host) do update set signed_at = now(), used_at = now()`,
        [account.id, hostOf(host) || host],
      );
  });
  return { who, at: state.at, title: state.title };
}

export async function patchSite(db: Database, account: Account, host: string, input: unknown) {
  const patch = SitePatch.safeParse(input);
  if (!patch.success) throw new AppError('invalid_site', 400);
  const { rowCount } = await withAccount(db, account.id, (c) =>
    c.query(
      `update browser_sites set paused = coalesce($3, paused), asked = coalesce($4, asked)
       where account_id = $1 and host = $2`,
      [account.id, host, patch.data.paused ?? null, patch.data.asked ?? null],
    ),
  );
  if (!rowCount) throw new AppError('site_not_found', 404);
}

/** Forgets a site: its sign-in is erased from the browser first, then its line here. */
export async function forgetSite(deps: BrowserDeps, account: Account, host: string): Promise<void> {
  const row = await rowOf(deps.db, account.id);
  if (!(await sitesOf(deps.db, account.id)).some((s) => s.host === host))
    throw new AppError('site_not_found', 404);
  if (row) {
    await awake(deps, account.id, IDLE_SECONDS);
    await ask(deps, account.id, row, '/forget', { host });
  }
  await withAccount(deps.db, account.id, (c) =>
    c.query('delete from browser_sites where account_id = $1 and host = $2', [account.id, host]),
  );
}

/** Erases the whole browser, and every sign-in with it. */
export async function eraseBrowser(
  deps: Pick<BrowserDeps, 'db' | 'machines'>,
  accountId: string,
): Promise<void> {
  const row = await rowOf(deps.db, accountId);
  if (!row) return;
  await deps.machines.erase(row.machine);
  await forgetMachine(deps.db, accountId);
}

/** Once a day, at a full hour: what nobody used for a month goes. */
export async function sweepBrowsers(deps: BrowserDeps): Promise<number> {
  const old = await withSystem(deps.db, async (c) => {
    const rows = await c.query<{ id: string }>(
      'select account_id as id from browsers where used_at < now() - make_interval(days => $1)',
      [KEPT_DAYS],
    );
    return rows.rows;
  });
  for (const { id } of old) await eraseBrowser(deps, id).catch(deps.onError);
  return old.length;
}
export function startSweep(deps: BrowserDeps): () => void {
  let timer: NodeJS.Timeout;
  const next = () => {
    const at = new Date();
    at.setUTCHours(24 + 3, 0, 0, 0);
    timer = setTimeout(() => {
      void sweepBrowsers(deps).catch(deps.onError);
      next();
    }, at.getTime() - Date.now());
    timer.unref();
  };
  next();
  return () => clearTimeout(timer);
}
