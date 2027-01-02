import { AppError, recordJournal, withAccount, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { checkLimit, spend } from './money.ts';
import type { AssistantDeps } from './turn.ts';
import {
  OWN_LIMITS,
  OwnAiInput,
  serviceAddress,
  type Brain,
  type OwnMaker,
  type OwnModel,
} from './domain.ts';

export type AiDeps = Pick<
  AssistantDeps,
  'db' | 'brain' | 'strong' | 'dailyLimit' | 'own' | 'onError'
>;

/** The AI that answers one person: Trame's within its day, or theirs within the limit they set. */
export interface Ai {
  brain: Brain | null;
  /** For what is hard, or what the first could not answer; null: there is only one. */
  strong: Brain | null;
  mine: boolean;
  /** Says no once the day is spent. */
  check(): Promise<void>;
  pay(cost: number): Promise<void>;
}

interface Kept {
  maker: string;
  model: string;
  sealed: string;
  ends: string;
  limit: string;
  broken: string | null;
  spent: string;
  about: (Omit<OwnModel, 'id'> & { service?: string; address?: string }) | null;
}
const moneyOf = (maker: OwnMaker) => maker.money ?? 'USD';
const listOf = async (maker: OwnMaker) =>
  typeof maker.models === 'function' ? maker.models() : maker.models;
const contextOf = (accountId: string) => `ai:${accountId}`;

const keptOf = (db: AiDeps['db'], accountId: string) =>
  withAccount(
    db,
    accountId,
    async (c) =>
      (
        await c.query<Kept>(
          `select o.maker, o.model, o.sealed, o.ends, o.daily_limit as "limit", o.broken, o.about,
             coalesce(d.own_cost, 0) as spent
           from own_ai o
           left join assistant_days d on d.account_id = o.account_id and d.day = current_date
           where o.account_id = $1`,
          [accountId],
        )
      ).rows[0],
  );

/** What a maker's refusal means to the person; null: a passing failure like any other. */
function reasonOf(error: unknown, maker: OwnMaker): string | null {
  const { status, reason } = (error ?? {}) as { status?: unknown; reason?: unknown };
  if (maker.open && (status === 404 || status === 405 || reason)) return 'own_ai_address';
  if (status === 401 || status === 403) return 'own_ai_refused';
  if (status === 402) return 'own_ai_empty';
  if (status === 404) return 'own_ai_model';
  if (status === 429) return 'own_ai_busy';
  return null;
}

/** Their AI, whose refusals are said as such; it never falls back on Trame's without a word. */
function told(
  brain: Brain,
  maker: OwnMaker,
  onState: (broken: string | null) => Promise<void>,
): Brain {
  const say = async <T>(work: () => Promise<T>): Promise<T> => {
    try {
      const done = await work();
      await onState(null);
      return done;
    } catch (error) {
      const reason = reasonOf(error, maker);
      if (!reason) throw error;
      // A limit reached for an instant leaves the key as good as it was.
      if (reason !== 'own_ai_busy') await onState(reason);
      throw new AppError(reason, reason === 'own_ai_busy' ? 429 : 409);
    }
  };
  return {
    think: (ask) => say(() => brain.think(ask)),
    look: (ask) => say(() => brain.look(ask)),
    ...(brain.search ? { search: (ask) => say(() => brain.search!(ask)) } : {}),
  };
}

const payOwn = (db: AiDeps['db'], accountId: string, cost: number) =>
  withSystem(db, (c) =>
    c.query(
      `insert into assistant_days (account_id, day, own_cost) values ($1, current_date, $2)
       on conflict (account_id, day) do update set own_cost = assistant_days.own_cost + excluded.own_cost`,
      [accountId, Math.ceil(cost)],
    ),
  );

export async function aiOf(deps: AiDeps, accountId: string): Promise<Ai> {
  const { db, own } = deps;
  const kept = own ? await keptOf(db, accountId) : undefined;
  const maker = own?.makers.find((m) => m.id === kept?.maker);
  if (!own || !kept || !maker)
    return {
      brain: deps.brain,
      strong: deps.strong ?? null,
      mine: false,
      check: () => checkLimit(deps, accountId),
      pay: (cost) => spend(db, accountId, cost),
    };
  let state = kept.broken;
  // Today's price when the list answers, else what was kept: a router's list being down stops nobody.
  const listed = (await listOf(maker).catch(() => [])).find((m) => m.id === kept.model);
  const model = listed ?? (kept.about ? { ...kept.about, id: kept.model } : null);
  if (!model) throw new AppError('own_ai_model', 409);
  const key = own.vault.open(kept.sealed, contextOf(accountId));
  const brain = maker.brain(key, model, kept.about?.address);
  return {
    mine: true,
    strong: null,
    brain: told(brain, maker, async (broken) => {
      if (broken === state) return;
      state = broken;
      await withSystem(db, (c) =>
        c.query('update own_ai set broken = $2 where account_id = $1', [accountId, broken]),
      );
    }),
    check: async () => {
      const now = await keptOf(db, accountId);
      if (now && Number(now.spent) >= Number(now.limit))
        throw new AppError('own_ai_day_spent', 429);
    },
    pay: async (cost) => {
      if (cost > 0) await payOwn(db, accountId, cost);
    },
  };
}

/** What the person sees: who they may choose, and what they chose; never the key. */
export async function readOwnAi(deps: AiDeps, account: Account) {
  const kept = deps.own ? await keptOf(deps.db, account.id) : undefined;
  const maker = deps.own?.makers.find((m) => m.id === kept?.maker);
  const named = Array.isArray(maker?.models)
    ? maker.models.find((m) => m.id === kept?.model)
    : null;
  return {
    trame: Boolean(deps.brain),
    makers: (deps.own?.makers ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      keys: m.keys ?? null,
      kind: m.router ? ('router' as const) : m.open ? ('open' as const) : ('maker' as const),
      money: moneyOf(m),
      limits: OWN_LIMITS[moneyOf(m)],
    })),
    mine: kept
      ? {
          maker: kept.maker,
          model: kept.model,
          name: kept.about?.name ?? named?.name ?? kept.model,
          service: kept.about?.address
            ? {
                name: kept.about.service!,
                address: kept.about.address,
                input: kept.about.input,
                output: kept.about.output,
              }
            : null,
          ends: kept.ends,
          limit: Number(kept.limit) / 1_000_000,
          spent: Number(kept.spent) / 1_000_000,
          broken: kept.broken,
        }
      : null,
  };
}

/** The models of one maker, as it tells them today. */
export async function listOwnModels(deps: AiDeps, id: string): Promise<OwnModel[]> {
  const maker = deps.own?.makers.find((m) => m.id === id);
  if (!maker) throw new AppError('not_found', 404);
  try {
    return await listOf(maker);
  } catch (error) {
    deps.onError?.(error);
    throw new AppError('own_ai_list', 502);
  }
}

/** Keeps their choice once the AI has really answered with that key and that model. */
export async function chooseOwnAi(deps: AiDeps, account: Account, input: unknown) {
  if (!deps.own) throw new AppError('own_ai_unavailable', 409);
  const parsed = OwnAiInput.safeParse(input);
  if (!parsed.success)
    throw new AppError(
      parsed.error.issues.some((i) => i.path[0] === 'key') ? 'own_ai_refused' : 'invalid_own_ai',
      400,
    );
  const { maker: id, limit, service } = parsed.data;
  const maker = deps.own.makers.find((m) => m.id === id);
  if (!maker || Boolean(maker.open) !== Boolean(service)) throw new AppError('invalid_own_ai', 400);
  const { min, max } = OWN_LIMITS[moneyOf(maker)];
  if (limit < min || limit > max) throw new AppError('invalid_own_ai', 400);
  const address = service ? serviceAddress(service.address) : undefined;
  if (address === null) throw new AppError('own_ai_address', 400);
  const model: OwnModel | undefined = service
    ? {
        id: parsed.data.model,
        name: parsed.data.model,
        input: service.input,
        output: service.output,
      }
    : (await listOwnModels(deps, id)).find((m) => m.id === parsed.data.model);
  if (!model) throw new AppError('invalid_own_ai', 400);
  const kept = await keptOf(deps.db, account.id);
  const context = contextOf(account.id);
  const key =
    parsed.data.key ??
    (kept?.maker === id && kept.about?.address === address
      ? deps.own.vault.open(kept.sealed, context)
      : null);
  if (!key) throw new AppError('own_ai_key_needed', 400);
  let tried = 0;
  if (parsed.data.key || kept?.model !== model.id || kept.broken) {
    try {
      const { cost } = await maker.brain(key, model, address).think({
        instructions: 'Answer with the word OK alone.',
        items: [{ kind: 'said', who: 'person', text: 'OK?' }],
        // Trame acts through tools: a model that refuses them is found out here, not in a conversation.
        tools: [
          {
            name: 'nothing',
            description: 'Does nothing. Never needed.',
            schema: { type: 'object', properties: {}, additionalProperties: false },
          },
        ],
        cacheKey: 'trame-hello',
      });
      tried = cost;
    } catch (error) {
      const reason = reasonOf(error, maker);
      // What the maker answered may quote the key: only its number is kept.
      if (!reason)
        deps.onError?.(
          new Error(`own ai: ${id} answered ${(error as { status?: number }).status ?? 'nothing'}`),
        );
      throw new AppError(reason ?? 'own_ai_failed', reason === 'own_ai_busy' ? 429 : 400);
    }
  }
  const { id: chosen, ...about } = model;
  const before = deps.own.makers.find((m) => m.id === kept?.maker);
  await withSystem(deps.db, async (c) => {
    // Two moneys do not add up: the day starts again in the new one.
    if (before && moneyOf(before) !== moneyOf(maker))
      await c.query(
        'update assistant_days set own_cost = 0 where account_id = $1 and day = current_date',
        [account.id],
      );
    await c.query(
      `insert into own_ai (account_id, maker, model, sealed, ends, daily_limit, about)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (account_id) do update set maker = excluded.maker, model = excluded.model,
         sealed = excluded.sealed, ends = excluded.ends, daily_limit = excluded.daily_limit,
         about = excluded.about,
         broken = null`,
      [
        account.id,
        id,
        chosen,
        deps.own!.vault.seal(key, context),
        key.slice(-4),
        Math.round(limit * 1_000_000),
        JSON.stringify({ ...about, ...(service ? { service: service.name, address } : {}) }),
      ],
    );
    await recordJournal(c, {
      accountId: account.id,
      actor: account.email,
      kind: 'ai.own_chosen',
      subject: account.id,
      data: { maker: id, model: chosen },
    });
  });
  if (tried) await payOwn(deps.db, account.id, tried);
  return readOwnAi(deps, account);
}

/** Back to Trame's AI; the key is erased. */
export async function forgetOwnAi(deps: AiDeps, account: Account) {
  await withSystem(deps.db, async (c) => {
    const gone = await c.query('delete from own_ai where account_id = $1', [account.id]);
    if (gone.rowCount)
      await recordJournal(c, {
        accountId: account.id,
        actor: account.email,
        kind: 'ai.own_removed',
        subject: account.id,
        data: {},
      });
  });
}
