import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import type { Account, Mailer, OutgoingMail } from '@trame/accounts';
import { describeTools, HOUSE, listTools, type OfferedTool } from '@trame/tools';
import { cardLines, nearest, Need, NOTHING, ofAction, ofOffer, type Ability } from './domain.ts';
import { ownAbilities } from './own.ts';
import { TEXTS } from './texts.ts';

/** Everything that can be done for a person, or nearly: one card each (spec 102). */
export async function inventory(
  db: Database,
  account: Account,
  offered: OfferedTool[],
  among?: string[],
): Promise<Ability[]> {
  const mine = (await listTools(db, account)).filter((t) => among?.includes(t.id) ?? true);
  const worked = await withAccount(db, account.id, async (c) => {
    const rows = await c.query<{ tool: string; action: string }>(
      `select distinct tool_id as tool, action from tool_calls where account_id = $1 and state = 'done'`,
      [account.id],
    );
    return new Set(rows.rows.map((r) => `${r.tool}:${r.action}`));
  });
  const offers = among
    ? []
    : offered.filter((o) => o.ready && !mine.some((t) => t.address === o.address));
  return [
    ...ownAbilities(),
    ...mine.flatMap((t) =>
      t.actions.map((a) => ofAction(t, a, t.address === HOUSE, worked.has(`${t.id}:${a.name}`))),
    ),
    ...offers.map(ofOffer),
  ];
}

export interface Offered {
  id: string;
  name: string;
}
const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * What an assistant is told when it looks for a way: the services as they are, one service's actions, the
 * cards closest to a need, or the offer to connect, which the console draws.
 */
export async function describeAbilities(
  db: Database,
  account: Account,
  args: Record<string, unknown>,
  { offered = [], among }: { offered?: OfferedTool[]; among?: string[] | undefined } = {},
): Promise<{ text: string; connect?: Offered }> {
  const wanted = textOf(args.connect).toLowerCase();
  if (wanted) {
    const offer = offered.find((o) => o.id === wanted || o.name.toLowerCase() === wanted);
    if (!offer?.ready || offer.address === HOUSE)
      return { text: `${wanted} is not offered here. ${NOTHING}` };
    if ((await listTools(db, account)).some((t) => t.address === offer.address))
      return {
        text: `${offer.name} is already there: see it with tools {tool:"${offer.name}"}. If it must be signed in to again, that is done in Settings › Services.`,
      };
    return {
      text: `The card to connect ${offer.name} is there. Say in one sentence what it will let you do for them, and stop: once it is connected they come back here and you go on. Where no card shows, give them the address of the page of their services.`,
      connect: { id: offer.id, name: offer.name },
    };
  }
  const words = textOf(args.words);
  const listed = () => describeTools(db, account, args, { offered, among });
  const named = textOf(args.tool).toLowerCase();
  if (named) {
    const cards = await inventory(db, account, offered, among);
    const missing = cards.find(
      (c) => c.way === 'connect' && [c.by.use, c.by.name.toLowerCase()].includes(named),
    );
    return { text: missing ? cardLines([missing]).join('') : await listed() };
  }
  if (!words) {
    const offers = (await inventory(db, account, offered, among)).filter(
      (c) => c.way === 'connect',
    );
    return {
      text: [
        await listed(),
        ...(offers.length
          ? ['Not connected, and what each would do here:', ...cardLines(offers)]
          : []),
        'This list is not a search: before saying that something cannot be done, call tools {words}.',
      ].join('\n'),
    };
  }
  const near = nearest(await inventory(db, account, offered, among), words);
  // Words about the subject hide what does it: what Trame does by itself is always said before a no.
  if (!near.length)
    return {
      text: `By yourself, whatever the subject, you can: ${ownAbilities()
        .map((c) => `${c.name.toLowerCase()} (${c.by.use})`)
        .join(', ')}. If one of these does it, use it now. Otherwise: ${NOTHING}`,
    };
  return {
    text: [
      'What can do it, the closest first. Use one that is ready before offering to connect another:',
      ...cardLines(near),
      'If none of them really does what they ask, say so rather than use one that is only close.',
    ].join('\n'),
  };
}

/** A need nothing meets, noted for the team after the person's yes: once for each person. */
export async function noteNeed(db: Database, account: Account, input: unknown): Promise<void> {
  const need = Need.safeParse((input as { need?: unknown } | null)?.need);
  if (!need.success) throw new AppError('invalid_need', 400, { path: 'need' });
  await withAccount(db, account.id, (c) =>
    c.query('insert into needs (account_id, need) values ($1, $2) on conflict do nothing', [
      account.id,
      need.data,
    ]),
  );
}

/** The needs still open, for the platform's administrators: how many asked, never who. */
export async function openNeeds(db: Database): Promise<{ need: string; people: number }[]> {
  return withSystem(
    db,
    async (c) =>
      (
        await c.query<{ need: string; people: number }>(
          `select need, count(*)::int as people from needs where met_at is null
           group by need order by people desc, min(created_at) limit 200`,
        )
      ).rows,
  );
}

/** A need is met: those who asked are told, once. Gives how many. */
export async function meetNeed(
  { db, mailer, publicUrl }: { db: Database; mailer: Mailer; publicUrl: string },
  input: unknown,
): Promise<number> {
  const need = Need.safeParse((input as { need?: unknown } | null)?.need);
  if (!need.success) throw new AppError('invalid_need', 400, { path: 'need' });
  const told = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ email: string; locale: 'fr' | 'en' }>(
          `with met as (update needs set met_at = now() where met_at is null and need = $1
             returning account_id)
           select a.email, a.locale from met join accounts a on a.id = met.account_id`,
          [need.data],
        )
      ).rows,
  );
  // One address that refuses does not stop the others; nobody is written to twice.
  await Promise.allSettled(told.map((t) => mailer.send(metMail(t, need.data, publicUrl))));
  return told.length;
}

function metMail(
  to: { email: string; locale: 'fr' | 'en' },
  need: string,
  publicUrl: string,
): OutgoingMail {
  const t = TEXTS[to.locale];
  return {
    to: to.email,
    subject: t.subject,
    text: `${t.text(need)}\n\n${t.button} : ${publicUrl}\n\nTrame · contact@kete.digital`,
    html: `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;color:#1d1d1f;max-width:480px">
<p>${t.text(need.replace(/&/g, '&amp;').replace(/</g, '&lt;'))}</p>
<p><a href="${publicUrl}" style="display:inline-block;background:#4a50d6;color:#fff;padding:10px 16px;border-radius:3px;text-decoration:none">${t.button}</a></p>
<p style="color:#6e6e73;font-size:12px">Trame · contact@kete.digital</p></div>`,
  };
}
