import { AppError, withAccount, withSystem } from '@trame/platform';
import { unplaced, unsaid } from '@trame/render';
import type { Account } from '@trame/accounts';
import { listTools } from '@trame/tools';
import { callSettingsOf } from './call-settings.ts';
import { DELEGATE } from './domain-tools.ts';
import { CallInput, MEMORY, type Shown, AloudInput, HeardInput } from './domain.ts';
import { recall, givenWords } from './domain-words.ts';
import {
  type AssistantDeps,
  type Turn,
  spaceFor,
  instructionsOf,
  toolsFor,
  NOT_ALOUD,
  results,
} from './turn.ts';
import { callsOf, checkLimit, noneLeft, spend, usageOf } from './money.ts';
import { readTalk, openTalk, keep, nameCall } from './talks.ts';
import { doTool } from './gesture.ts';
import { work } from './work.ts';
import { drawnIn } from './written.ts';

/** Opens a spoken conversation, new or going on from one: its ticket, and where its words are kept. */
export async function openCall(
  deps: AssistantDeps,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<{
  talk: string;
  title: string;
  addresses: string[];
  /** The connected tools, so that the one at work shows by its logo. */
  services: { name: string; preset: string | null }[];
  /** Which camera they like a video call to open with. */
  camera: 'auto' | 'back' | 'front';
}> {
  const { db, voice } = deps;
  if (!voice) throw new AppError('voice_unavailable', 409);
  const parsed = CallInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_talk', 400);
  // Minutes included or bought are theirs: only calls no plan counts fall under the day's limit.
  const calls = await callsOf(deps, account.id);
  if (calls.allowed === null) await checkLimit(deps, account.id);
  if (noneLeft(calls)) throw new AppError('calls_spent', 429);
  const turn: Turn = {
    account,
    space: await spaceFor(db, account, spaceId),
    via: 'voice',
    timeZone: parsed.data.timeZone,
  };
  const before = parsed.data.talk ? await readTalk(db, account, parsed.data.talk) : [];
  const past = before
    .slice(-MEMORY)
    .map(
      (m) =>
        `${m.who === 'person' ? 'They' : 'You'}: ${unplaced(m.text).slice(0, 600)}${recall(m.shown)}${givenWords(m.shown, 1500)}`,
    );
  const set = await callSettingsOf(db, account);
  const [instructions, what] = await Promise.all([
    instructionsOf(deps, turn, 'voice', parsed.data.on, set.watches),
    // What the space holds, known from the first word: most questions then need one look, not three.
    doTool(deps, turn, 'find', {}),
  ]);
  let addresses: string[];
  try {
    ({ addresses } = await voice.ticket({
      instructions: [
        instructions,
        `\nWhat the space holds now:\n${what.text.slice(0, 24_000)}`,
        past.length ? `\nSaid earlier in this conversation:\n${past.join('\n')}` : '',
      ].join('\n'),
      tools: toolsFor('voice'),
      set,
      locale: account.locale,
    }));
  } catch (error) {
    deps.onError?.(error);
    throw new AppError('voice_failed', 502);
  }
  const { id: talk, title } = await openTalk(db, turn, parsed.data.talk, null);
  // The first minute is counted now: a call that never says how long it lasted still counts.
  await spend(db, account.id, voice.price(60, 0), { counted: calls.allowed !== null });
  const services = (await listTools(db, account)).map(({ name, preset }) => ({ name, preset }));
  return { talk, title, addresses, services, camera: set.camera };
}

/** A gesture asked aloud: the same tools, the same rights, the same drawings as in writing. */
export async function doAloud(
  deps: AssistantDeps,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<{ text: string; shown: Shown[]; written?: string }> {
  const parsed = AloudInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_talk', 400);
  const { timeZone, drawing } = parsed.data;
  // Asked for what only the written half has: the work goes there, instead of being refused.
  const { name, args } = NOT_ALOUD.has(parsed.data.name)
    ? {
        name: DELEGATE.name,
        args: {
          work: `Do now what they just asked for. Begun aloud with ${parsed.data.name}: ${JSON.stringify(parsed.data.args).slice(0, 6000)}`,
        },
      }
    : parsed.data;
  if ((await callsOf(deps, account.id)).allowed === null) await checkLimit(deps, account.id);
  // Aloud it writes without looking at what is there: several at once go through the half that reads.
  const { ops } = args as { ops?: unknown };
  const many = name === 'remember' && Array.isArray(ops) ? (ops as unknown[]) : [];
  if (many.filter((o) => (o as { op?: unknown } | null)?.op === 'entry.create').length > 2)
    return {
      text: `Nothing was written: several things at once go through ${DELEGATE.name}, which knows what is already there. Call it now.`,
      shown: [],
    };
  const space = await spaceFor(deps.db, account, spaceId);
  const drawn = parsed.data.talk
    ? drawnIn(
        // Not kept yet, or erased since: nothing was drawn.
        await readTalk(deps.db, account, parsed.data.talk).then(
          (all) => all.flatMap((m) => m.shown),
          () => [],
        ),
      )
    : [];
  const turn: Turn = {
    account,
    space,
    via: 'voice',
    timeZone,
    // Without the marks of where drawings stand: it would copy them instead of drawing.
    heard: parsed.data.said.flatMap((m) => {
      const text = unplaced(unsaid(m.text));
      return text ? [{ who: m.who, text }] : [];
    }),
    earlier: () => drawn,
    drawn: (id) => [...(drawing ? [drawing] : []), ...drawn].find((d) => d.id === id)?.visual,
  };
  const done = await doTool(deps, turn, name, args, drawing, work);
  // Said with each result: a voice that only looked something up believes it has shown it.
  return name === DELEGATE.name || results(done.shown).length
    ? done
    : {
        ...done,
        text: `${done.text}\n[For you alone: nothing of this is on their screen. If they asked to see it, call ${DELEGATE.name} now, and say nothing is shown before.]`,
      };
}

/** What was said aloud, kept like the rest of the conversation, and what it cost. */
export async function keepHeard(
  deps: AssistantDeps,
  account: Account,
  id: string,
  input: unknown,
): Promise<{ over: 'assistant_day_spent' | 'calls_spent' | null; title?: string }> {
  const parsed = HeardInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_talk', 400);
  const { said, heard, spoken, used, end } = parsed.data;
  const known = await withAccount(deps.db, account.id, (c) =>
    c.query('select 1 from talks where id = $1 and account_id = $2', [id, account.id]),
  );
  if (!known.rowCount) throw new AppError('talk_not_found', 404);
  await keep(
    deps.db,
    account,
    id,
    said.map((s) => (s.spoken && s.who === 'trame' ? { ...s, text: unsaid(s.text) } : s)),
  );
  const before = await callsOf(deps, account.id);
  const counted = before.allowed !== null;
  if (heard > 0 && deps.callSpent) await deps.callSpent(account.id, before.seconds, heard);
  await spend(deps.db, account.id, deps.voice?.price(heard, spoken) ?? 0, {
    seconds: heard + spoken,
    // The microphone is open for the whole call: what it heard is how long the call lasted.
    call: heard,
    counted,
  });
  // What the camera and the length of the conversation cost: known, never taken from their day.
  if (used)
    await spend(deps.db, account.id, deps.voice?.context(heard, used) ?? 0, { counted: true });
  if (heard >= 1)
    await withSystem(deps.db, (c) =>
      c.query(
        'update talks set call_seconds = call_seconds + $3 where id = $1 and account_id = $2',
        [id, account.id, Math.round(heard)],
      ),
    );
  if (end) return { over: null, title: await nameCall(deps, account, id) };
  const over = (await usageOf(deps.db, account.id)).limited >= deps.dailyLimit;
  if (over && !counted) return { over: 'assistant_day_spent' };
  return { over: noneLeft(await callsOf(deps, account.id)) ? 'calls_spent' : null };
}
