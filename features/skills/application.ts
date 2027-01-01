import { AppError, withAccount, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { baseSkills } from '@trame/contracts';
import { requireRole } from '@trame/spaces';
import { readStructure } from '@trame/structure';
import {
  BY_HAND,
  MAX_RULES,
  RuleChange,
  RuleInput,
  TRIED_ON,
  twinOf,
  type ByHand,
  type Measure,
  type Rule,
} from './domain.ts';

/** Reads a new rule against those there are and the last works: their numbers, or null without an AI. */
export type Weigh = (
  account: Account,
  ask: {
    spaceId: string;
    text: string;
    about: string;
    rules: { text: string; about: string }[];
    works: { asked: string; gave: string }[];
  },
) => Promise<{ same: number | null; against: number | null; unlike: number[] } | null>;

export interface SkillsDeps {
  db: Database;
  weigh?: Weigh | undefined;
}

const COLUMNS = `id, skill, text, was, about, shared, active, again,
  account_id = trame_account_id() as mine`;

/** The skill meant by an id, a key or a name: what its rules hang on. */
export async function skillNamed(
  db: Database,
  account: Account,
  spaceId: string,
  wanted: string,
): Promise<{ key: string; name: string }> {
  const { skills } = await readStructure(db, account, spaceId);
  const low = wanted.trim().toLowerCase();
  const own = skills.find((s) => s.id === wanted || s.name.toLowerCase() === low);
  if (own) return { key: own.id, name: own.name };
  const base = baseSkills(account.locale, skills).find(
    (s) => s.key === low || s.name.toLowerCase() === low,
  );
  if (!base) throw new AppError('skill_not_found', 404);
  return { key: base.key, name: base.name };
}

/** The rules the person follows in a space: theirs, and those given to everyone there. */
export async function listRules(
  db: Database,
  account: Account,
  spaceId: string,
  skill?: string,
): Promise<Rule[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<Rule>(
          `select ${COLUMNS} from skill_rules where space_id = $1 and ($2::text is null or skill = $2)
           order by created_at, id`,
          [spaceId, skill ?? null],
        )
      ).rows,
  );
}

export interface Learnt {
  rule: Rule;
  /** It was kept already: said again, or said in other words. */
  known: boolean;
  /** How many of the last works did otherwise, out of how many. */
  unlike: number;
  tried: number;
}

/**
 * Keeps a correction as a rule. Said again, it stays one and is counted; against another, nothing is kept
 * until the person chose which one holds.
 */
export async function learnRule(
  deps: SkillsDeps,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<Learnt> {
  const { db } = deps;
  const parsed = RuleInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_rule', 400);
  const { text, about, shared, instead } = parsed.data;
  await requireRole(db, account.id, spaceId, shared ? 'apply' : 'read');
  const skill = await skillNamed(db, account, spaceId, parsed.data.skill);
  const held = await listRules(db, account, spaceId, skill.key);
  const old = instead ? held.find((r) => r.id === instead && r.mine) : undefined;
  if (instead && !old) throw new AppError('rule_not_found', 404);
  const others = held.filter((r) => r.active && r.id !== instead);
  const works = await lastWorks(db, account, spaceId, skill.key);
  let same = twinOf(
    held.filter((r) => r.id !== instead),
    text,
    about,
  );
  let unlike = 0;
  if (!same) {
    const read = await deps.weigh?.(account, { spaceId, text, about, rules: others, works });
    unlike = read?.unlike.length ?? 0;
    if (typeof read?.same === 'number') same = others[read.same];
    const against = typeof read?.against === 'number' ? others[read.against] : undefined;
    if (!same && against)
      throw new AppError('rule_against', 409, { rule: against.id, text: against.text });
  }
  if (!same && !old && held.filter((r) => r.mine).length >= MAX_RULES)
    throw new AppError('rules_full', 409, { max: MAX_RULES });
  const rule = await withAccount(db, account.id, async (c) => {
    const kept = old ?? (same?.mine ? same : undefined);
    const { rows } = kept
      ? await c.query<Rule>(
          // Said again in other words, the last ones hold.
          `update skill_rules set was = case when text = $2 then was else text end, text = $2, about = $3,
             active = true, again = again + $4, shared = shared or $5, updated_at = now()
           where id = $1 returning ${COLUMNS}`,
          [kept.id, text, old ? about : kept.about, old ? 0 : 1, shared],
        )
      : await c.query<Rule>(
          `insert into skill_rules (space_id, account_id, skill, text, about, shared)
           values ($1, $2, $3, $4, $5, $6) returning ${COLUMNS}`,
          [spaceId, account.id, skill.key, text, about, shared],
        );
    await c.query(
      `update skill_uses set state = 'corrected' where id = (
         select id from skill_uses where account_id = $1 and space_id = $2 and skill = $3
           and created_at > now() - interval '7 days' order by created_at desc limit 1)`,
      [account.id, spaceId, skill.key],
    );
    return rows[0]!;
  });
  return { rule, known: Boolean(same), unlike, tried: works.length };
}

export async function changeRule(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
  input: unknown,
): Promise<Rule> {
  const parsed = RuleChange.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_rule', 400);
  const { text, about, active, back } = parsed.data;
  const row = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<Rule>(
          `update skill_rules set
             text = case when $7 then coalesce(was, text) else coalesce($4, text) end,
             was = case when $7 then text when $4 is null or $4 = text then was else text end,
             about = coalesce($5, about), active = coalesce($6, active), updated_at = now()
           where id = $1 and space_id = $2 and account_id = $3 returning ${COLUMNS}`,
          [id, spaceId, account.id, text ?? null, about ?? null, active ?? null, back ?? false],
        )
      ).rows[0],
  );
  if (!row) throw new AppError('rule_not_found', 404);
  return row;
}

export async function dropRule(db: Database, account: Account, spaceId: string, id: string) {
  const { rowCount } = await withAccount(db, account.id, (c) =>
    c.query('delete from skill_rules where id = $1 and space_id = $2 and account_id = $3', [
      id,
      spaceId,
      account.id,
    ]),
  );
  if (!rowCount) throw new AppError('rule_not_found', 404);
}

/** The last works of a skill that were not corrected. */
async function lastWorks(db: Database, account: Account, spaceId: string, skill: string) {
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ asked: string; gave: string }>(
          `select asked, gave from skill_uses where account_id = $1 and space_id = $2 and skill = $3
           and state <> 'corrected' order by (state = 'accepted') desc, created_at desc limit $4`,
          [account.id, spaceId, skill, TRIED_ON],
        )
      ).rows,
  );
}

/** What is kept of a work, to read a rule against it later; the older ones keep their figures only. */
const KEPT = 6000;
export async function noteUse(
  db: Database,
  account: Account,
  spaceId: string,
  use: {
    skill: string;
    asked: string;
    gave: string;
    faults: string[];
    cost: number;
    ms: number;
  },
): Promise<string> {
  return withAccount(db, account.id, async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into skill_uses (space_id, account_id, skill, asked, gave, faults, cost, ms)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [
        spaceId,
        account.id,
        use.skill,
        use.asked.slice(0, 1000),
        use.gave.slice(0, KEPT),
        JSON.stringify(use.faults),
        Math.ceil(use.cost),
        Math.round(use.ms),
      ],
    );
    await c.query(
      `update skill_uses set asked = '', gave = '' where gave <> '' and id in (
         select id from skill_uses where account_id = $1 and space_id = $2 and skill = $3
         order by created_at desc offset 10)`,
      [account.id, spaceId, use.skill],
    );
    return rows[0]!.id;
  });
}

/** The person's word on one work. */
export async function judgeUse(db: Database, account: Account, id: string, right: boolean) {
  const { rowCount } = await withAccount(db, account.id, (c) =>
    c.query('update skill_uses set state = $3 where id = $1 and account_id = $2', [
      id,
      account.id,
      right ? 'accepted' : 'corrected',
    ]),
  );
  if (!rowCount) throw new AppError('use_not_found', 404);
}
export async function statesOf(
  db: Database,
  account: Account,
  ids: string[],
): Promise<Map<string, 'given' | 'accepted' | 'corrected'>> {
  if (!ids.length) return new Map();
  const { rows } = await withAccount(db, account.id, (c) =>
    c.query<{ id: string; state: 'given' | 'accepted' | 'corrected' }>(
      'select id, state from skill_uses where account_id = $1 and id = any($2::uuid[])',
      [account.id, ids],
    ),
  );
  return new Map(rows.map((r) => [r.id, r.state]));
}

/** What was learnt on each skill, and how it goes. */
export async function readLearnt(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<Record<string, { rules: Rule[]; measure: Measure | null }>> {
  const rules = await listRules(db, account, spaceId);
  const { rows } = await withAccount(db, account.id, (c) =>
    c.query<Measure & { skill: string }>(
      `select skill, count(*)::int as times, count(*) filter (where state = 'accepted')::int as accepted,
         count(*) filter (where state = 'corrected')::int as corrected, 0 as again,
         avg(cost)::float8 as cost, avg(ms)::float8 as ms
       from skill_uses where account_id = $1 and space_id = $2 group by skill`,
      [account.id, spaceId],
    ),
  );
  return Object.fromEntries(
    [...new Set([...rules.map((r) => r.skill), ...rows.map((r) => r.skill)])].map((key) => {
      const mine = rules.filter((r) => r.skill === key);
      const row = rows.find((r) => r.skill === key);
      const again = mine.reduce((n, r) => n + (r.mine ? r.again : 0), 0);
      return [
        key,
        {
          rules: mine,
          measure: row
            ? {
                times: row.times,
                accepted: row.accepted,
                corrected: row.corrected,
                again,
                cost: row.cost,
                ms: row.ms,
              }
            : null,
        },
      ];
    }),
  );
}

/**
 * What the person changed by hand after Trame wrote it, twice or more on the same detail (spec 108). Told
 * once: what is returned is marked as brought up.
 */
export async function takeNoticed(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<ByHand[]> {
  const found = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ type: string; key: string; times: number; from: unknown; to: unknown }>(
          `with written as (
             select e->>'id' as id, e->'after'->'values' as vals from changes ch,
               jsonb_array_elements(ch.effects) e
             where ch.space_id = $1 and ch.state = 'applied' and ch.via <> 'console'
               and ch.account_id = $2 and e->>'kind' = 'entry.created'
               and ch.created_at > now() - interval '60 days'),
           corrected as (
             select en.type_id, w.id, f.key, w.vals->f.key as was, f.value as now, ch.created_at
             from changes ch, jsonb_array_elements(ch.effects) e
               join written w on w.id = e->>'id'
               join entries en on en.id = (e->>'id')::uuid,
               jsonb_each(e->'after'->'values') f
             where ch.space_id = $1 and ch.state = 'applied' and ch.via = 'console'
               and ch.account_id = $2 and e->>'kind' = 'entry.updated'
               and ch.created_at > now() - interval '60 days'
               and w.vals ? f.key and e->'before'->'values'->f.key = w.vals->f.key
               and f.value <> w.vals->f.key)
           select type_id as type, key, count(distinct id)::int as times,
             (array_agg(was order by created_at desc))[1] as "from",
             (array_agg(now order by created_at desc))[1] as "to"
           from corrected group by type_id, key having count(distinct id) >= $3
           order by times desc limit 3`,
          [spaceId, account.id, BY_HAND],
        )
      ).rows,
  );
  if (!found.length) return [];
  const { types } = await readStructure(db, account, spaceId);
  const fresh: ByHand[] = [];
  for (const f of found) {
    const type = types.find((t) => t.id === f.type);
    const field = type?.fields.find((d) => d.key === f.key);
    // A box ticked or a state that moves on is life going on, not a correction.
    if (!type || !field || ['choice', 'checkbox', 'date', 'rollup', 'formula'].includes(field.kind))
      continue;
    const { rowCount } = await withAccount(db, account.id, (c) =>
      c.query(
        'insert into skill_noticed (account_id, space_id, mark) values ($1, $2, $3) on conflict do nothing',
        [account.id, spaceId, `${f.type}.${f.key}`],
      ),
    );
    const said = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
    if (rowCount)
      fresh.push({
        type: type.name,
        field: field.label,
        times: f.times,
        from: said(f.from),
        to: said(f.to),
      });
  }
  return fresh;
}
