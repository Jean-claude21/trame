import { AppError, withAccount, withSystem, type Database, type Scoped } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { baseSkills } from '@trame/contracts';
import { readStructure } from '@trame/structure';
import { listTools } from '@trame/tools';
import { startDay } from '@trame/day';
import {
  ALIKE_DAYS,
  AT_ONCE,
  FORGOTTEN_DAYS,
  AIM_REST_DAYS,
  AIM_TOOL,
  aimAct,
  IDEA_TOOL,
  IdeaAnswer,
  IdeaInput,
  ideasSaid,
  LATER_DAYS,
  lookingFor,
  MOST_WAITING,
  sameIdea,
  TEXTS,
  touched,
  type Idea,
} from './domain.ts';

const COLUMNS = `id, space_id as "spaceId", title, why, proof, act, source, aim, state,
  asked_at as "askedAt", created_at as "createdAt"`;
/** Put to them and without an answer, « later » included once its day has come. */
const WAITING = `state in ('new', 'later') and asked_at <= now()
  and asked_at > now() - interval '${FORGOTTEN_DAYS} days'`;

/** The ideas that wait for the person's word, the latest first; or the last ones, answered too. */
export async function listIdeas(db: Database, account: Account, all = false): Promise<Idea[]> {
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<Idea>(
          `select ${COLUMNS} from ideas where account_id = $1 ${all ? '' : `and ${WAITING}`}
           order by asked_at desc, id limit 50`,
          [account.id],
        )
      ).rows,
  );
}

/** What was said of ideas before, so that none comes back. */
async function past(c: Scoped, accountId: string) {
  return (
    await c.query<Pick<Idea, 'title' | 'proof' | 'act' | 'state'> & { recent: boolean }>(
      `select title, proof, act, state, created_at > now() - interval '${ALIKE_DAYS} days' as recent
       from ideas where account_id = $1 order by created_at desc limit 120`,
      [accountId],
    )
  ).rows;
}

/** Keeps one idea, unless it was already put to them, refused, or too many wait. */
export async function addIdea(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<Idea> {
  const parsed = IdeaInput.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_idea', 400, {
      path: parsed.error.issues[0]?.path.join('.'),
      why: parsed.error.issues[0]?.message,
    });
  const idea = parsed.data;
  // What they read is what is written: never the words of who found it.
  if (idea.aim) idea.act = aimAct(idea.aim, account.locale);
  await requireRole(db, account.id, spaceId, 'read');
  return withSystem(db, async (c) => {
    await c.query('select 1 from accounts where id = $1 for update', [account.id]);
    const before = (await past(c, account.id)).find((i) => sameIdea(i, idea, i.recent));
    if (before) throw new AppError(before.state === 'no' ? 'idea_refused' : 'idea_known', 409);
    const waiting = await c.query(`select 1 from ideas where account_id = $1 and ${WAITING}`, [
      account.id,
    ]);
    if (waiting.rowCount! >= MOST_WAITING) throw new AppError('ideas_enough', 409);
    return (
      await c.query<Idea>(
        `insert into ideas (account_id, space_id, title, why, proof, act, source, aim)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${COLUMNS}`,
        [
          account.id,
          spaceId,
          idea.title,
          idea.why,
          idea.proof,
          idea.act,
          idea.source,
          idea.aim && JSON.stringify(idea.aim),
        ],
      )
    ).rows[0]!;
  });
}

/** Their word on an idea, once: a second yes would do it twice. */
export async function answerIdea(
  db: Database,
  account: Account,
  id: string,
  said: unknown,
  timeZone = 'UTC',
): Promise<Idea> {
  const answer = IdeaAnswer.safeParse(said);
  if (!answer.success) throw new AppError('invalid_input', 400, { path: 'answer' });
  const row = await withSystem(
    db,
    async (c) =>
      (
        await c.query<Idea>(
          `update ideas set state = $3, answered_at = now(),
             asked_at = case when $3 = 'later' then now() + interval '${LATER_DAYS} days' else asked_at end
           where id = $1 and account_id = $2 and state in ('new', 'later') and asked_at <= now()
           returning ${COLUMNS}`,
          [id, account.id, answer.data],
        )
      ).rows[0],
  );
  if (!row) throw new AppError('idea_answered', 409);
  if (answer.data === 'yes' && row.aim) {
    const { aim } = row;
    try {
      await startDay({ db, read: async () => aim }, account, {
        space: row.spaceId,
        words: TEXTS[account.locale].said(row.title),
        today: new Date().toLocaleDateString('en-CA', { timeZone }),
      });
    } catch (error) {
      // Nothing was made: it waits again for their word.
      await withSystem(db, (c) =>
        c.query(`update ideas set state = 'new', answered_at = null where id = $1`, [row.id]),
      );
      throw error;
    }
  }
  return row;
}

export interface IdeasDeps {
  db: Database;
  /** The person's clock, away from their screen. */
  zoneOf: (account: Account) => Promise<string | null>;
  /** How many aims the person follows; left out, none is ever proposed. */
  aims?: (account: Account, timeZone: string) => Promise<number>;
  /** Trame's own AI, looking only: it may read, and hand over with `own`. */
  look: (ask: {
    accountId: string;
    spaceId: string;
    timeZone: string;
    text: string;
    /** The tools it may read, by id. */
    among: string[];
    own: {
      def: typeof IDEA_TOOL | typeof AIM_TOOL;
      run: (args: Record<string, unknown>) => Promise<string>;
    };
  }) => Promise<void>;
  /** Trame's own AI, doing what the person agreed to. */
  work: (ask: {
    accountId: string;
    spaceId: string;
    timeZone: string;
    text: string;
    said: string;
  }) => Promise<{ text: string } | null>;
}

/** Looks for ideas, and says them; null when there is nothing worth it. */
export async function seekIdeas(
  deps: IdeasDeps,
  ask: {
    accountId: string;
    spaceId: string;
    timeZone: string;
    tools?: string[] | undefined;
    text?: string | undefined;
  },
) {
  const { db } = deps;
  const account = await accountById(db, ask.accountId);
  if (!account) throw new AppError('forbidden', 403);
  const { back, waiting, before, asked } = await withSystem(db, async (c) => {
    // Those put off come first: their day has come.
    const back = (
      await c.query<Idea>(
        `update ideas set state = 'new', asked_at = now() where id in (
           select id from ideas where account_id = $1 and state = 'later' and asked_at <= now()
           order by asked_at limit ${AT_ONCE}) returning ${COLUMNS}`,
        [account.id],
      )
    ).rows;
    const waiting = await c.query(`select 1 from ideas where account_id = $1 and ${WAITING}`, [
      account.id,
    ]);
    const aims = await c.query(
      `select 1 from ideas where account_id = $1 and aim is not null
       and greatest(asked_at, answered_at) > now() - interval '${AIM_REST_DAYS} days' limit 1`,
      [account.id],
    );
    return {
      back,
      waiting: waiting.rowCount ?? 0,
      before: await past(c, account.id),
      asked: Boolean(aims.rowCount),
    };
  });
  const found: Idea[] = [];
  const room = Math.min(AT_ONCE - back.length, MOST_WAITING - waiting);
  if (room > 0) {
    const [tools, { skills }, aims] = await Promise.all([
      listTools(db, account),
      readStructure(db, account, ask.spaceId),
      // Not known: none is proposed.
      asked ? null : (deps.aims?.(account, ask.timeZone).catch(() => null) ?? null),
    ]);
    const aim = aims === 0;
    const open = tools.filter(
      (t) => !t.paused && t.state === 'connected' && (ask.tools?.includes(t.id) ?? true),
    );
    // The person's own skill takes the place of Trame's, under the same name.
    const own = baseSkills(account.locale).find((s) => s.key === 'ideas')!;
    const said = (i: (typeof before)[number]) => i.title;
    const looking = deps.look({
      ...ask,
      text: lookingFor({
        room,
        way: skills.find((s) => s.name.toLowerCase() === own.name.toLowerCase())?.body ?? own.body,
        text: ask.text,
        services: open.map((t) => t.name),
        refused: before.filter((i) => i.state === 'no').map((i) => `${i.title}: ${i.act}`),
        known: before.filter((i) => i.state !== 'no').map(said),
        aim,
      }),
      among: open.map((t) => t.id),
      own: {
        def: aim ? AIM_TOOL : IDEA_TOOL,
        run: async (args) => {
          if (found.length >= room) return 'Enough: stop here.';
          if (args.aim && (!aim || found.some((i) => i.aim)))
            return 'Refused: one aim at a time. Leave it.';
          const idea = await addIdea(db, account, ask.spaceId, args);
          found.push(idea);
          return `Kept (${found.length} of ${room} at most).`;
        },
      },
    });
    // Cut short after it handed some over: those are kept, and said.
    await looking.catch((error: unknown) => {
      if (!back.length && !found.length) throw error;
    });
  }
  const ideas = [...back, ...found];
  return ideas.length ? ideasSaid(ideas, account.locale) : null;
}

/** An answer touched away from the console: what to say at once, and the work a yes asks for. */
export async function answerTouched(
  deps: IdeasDeps,
  accountId: string,
  data: string,
): Promise<{ say: string; follow?: () => Promise<string> } | null> {
  const touch = touched(data);
  const account = touch && (await accountById(deps.db, accountId));
  if (!touch || !account) return null;
  const t = TEXTS[account.locale];
  const timeZone = (await deps.zoneOf(account)) ?? 'UTC';
  let idea: Idea;
  try {
    idea = await answerIdea(deps.db, account, touch.id, touch.answer, timeZone);
  } catch (error) {
    if (error instanceof AppError) return { say: t.gone };
    throw error;
  }
  if (touch.answer !== 'yes')
    return { say: touch.answer === 'no' ? t.refused(idea.title) : t.postponed(idea.title) };
  if (idea.aim) return { say: t.done };
  return {
    say: t.doing(idea.title),
    follow: async () => {
      const done = await deps.work({
        accountId,
        spaceId: idea.spaceId,
        timeZone,
        said: t.said(idea.title),
        text: `The person read this idea and said yes. Do exactly this, nothing more, then say in a line or two what was done and what still waits for them: ${idea.act}\n(The idea: ${idea.title}. It rested on: ${idea.proof})`,
      });
      return done?.text ?? t.done;
    },
  };
}
