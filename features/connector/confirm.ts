import { randomInt } from 'node:crypto';

/** Something asked for that waits for the person's yes; in memory, ten minutes at most. */
export interface Waiting {
  account: string;
  client: string;
  /** What will be done, in words. */
  said: string;
  /** The message of the person it was asked in, when the door knows it. */
  turn?: string | undefined;
  at: number;
  run: () => Promise<string>;
}
const TEN_MINUTES = 600_000;
/** Shorter than this, nobody read the question. */
const TOO_SOON = 3_000;
const MOST = 5_000;
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const waiting = new Map<string, Waiting>();
/** When calls to outside tools were asked, by their id: the same rule holds for them. */
const asked = new Map<string, Pick<Waiting, 'at' | 'turn' | 'account' | 'said'>>();

function tidy(now: number) {
  for (const held of [waiting, asked] as Map<string, { at: number }>[])
    for (const [key, w] of held)
      if (now - w.at > TEN_MINUTES || held.size > MOST) held.delete(key);
      else break;
}

/** Holds what was asked, and gives the code that lets it go. */
export function hold(ask: Omit<Waiting, 'at'>, now = Date.now()): string {
  tidy(now);
  const code = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  waiting.set(code, { ...ask, at: now });
  return code;
}
/** The code of the same thing, asked in an earlier message of the same conversation: a yes is not asked twice. */
export function heldBefore(ask: Pick<Waiting, 'account' | 'client' | 'said' | 'turn'>) {
  tidy(Date.now());
  const talk = ask.turn?.split(':')[0];
  if (!talk) return undefined;
  for (const [code, w] of waiting)
    if (
      w.account === ask.account &&
      w.client === ask.client &&
      w.said === ask.said &&
      w.turn !== ask.turn &&
      w.turn?.startsWith(`${talk}:`)
    )
      return code;
  return undefined;
}
export function heldCall(id: string, ask: Pick<Waiting, 'account' | 'said' | 'turn'>): void {
  const now = Date.now();
  tidy(now);
  asked.set(id, { ...ask, at: now });
}
/** What waits in one conversation: a chat keeps the words from one message to the next, not the codes. */
export function waitingIn(account: string, talk: string, now = Date.now()): string[] {
  tidy(now);
  return [...waiting, ...asked].flatMap(([code, w]) =>
    w.account === account && w.turn?.startsWith(`${talk}:`) && now - w.at <= TEN_MINUTES
      ? [`{code:"${code}"}: ${w.said}`]
      : [],
  );
}
/** A call is decided: nothing waits any more. */
export const letCallGo = (id: string) => void asked.delete(id);

/** Why a yes comes too early to be the person's; null when it can be theirs. */
function early(was: Pick<Waiting, 'at' | 'turn'>, turn: string | undefined, now: number) {
  // A chat knows its messages; elsewhere, only time says that someone could have read the question.
  const known = was.turn !== undefined && turn !== undefined;
  return (known ? was.turn === turn : now - was.at < TOO_SOON)
    ? 'Not done: the person has not answered yet. Tell them what it will do, ask, and stop here; their yes comes in their next words.'
    : null;
}
export function callTooEarly(id: string, turn?: string, now = Date.now()): string | null {
  const was = asked.get(id);
  return was ? early(was, turn, now) : null;
}

/** Takes what waits under a code: once, by the one who asked, for the same person. */
export function take(
  code: string,
  who: { account: string; client: string; turn?: string | undefined },
  now = Date.now(),
): { waiting: Waiting } | { problem: string } {
  tidy(now);
  const w = waiting.get(code);
  if (!w || w.account !== who.account || w.client !== who.client || now - w.at > TEN_MINUTES)
    return { problem: 'Nothing waits under this code (ten minutes at most, once). Ask again.' };
  const problem = early(w, who.turn, now);
  if (problem) return { problem };
  waiting.delete(code);
  return { waiting: w };
}
