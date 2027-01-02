import { randomUUID } from 'node:crypto';
import { type Database, AppError } from '@trame/platform';
import { picturesIn, unplaced } from '@trame/render';
import type { Account } from '@trame/accounts';
import { listChanges } from '@trame/entries';
import { waitingIn } from '@trame/connector';
import { listTools, endedCall, toolText } from '@trame/tools';
import { aiOf } from './own.ts';
import { answers } from './give.ts';
import { craft } from './checking.ts';
import { noteWork } from './rereading.ts';
import { type Shown, type TalkEvent, TalkInput, MEMORY, type Item } from './domain.ts';
import { givenWords, recall, inSight } from './domain-words.ts';
import { type AssistantDeps, type Turn, spaceFor, instructionsOf, latest } from './turn.ts';
import { openTalk, readTalk, keep } from './talks.ts';
import { written, drawnIn } from './written.ts';
import { work } from './work.ts';

/** The person's word on what waited, as Trame reads it. */
async function accepted(
  db: Database,
  account: Account,
  after: { kind: 'call' | 'change' | 'connect' | 'browser'; id: string },
  used: (by: Shown) => void,
): Promise<string> {
  if (after.kind === 'connect') {
    const tool = (await listTools(db, account)).find((t) => t.preset === after.id);
    return tool?.state === 'connected'
      ? `I connected ${tool.name}. Go on with what I had asked.`
      : `${after.id} is not connected yet. Say so, and how else what I asked can be done.`;
  }
  if (after.kind === 'browser')
    return 'I did my part in the browser and gave it back to you. Read the page (browse read), then go on with what I had asked. If my part is not done after all, tell me what is left.';
  if (after.kind === 'change')
    return `I accepted the proposed change ${after.id}: it is applied. If what I asked for needs more, do it now; else say in one sentence that it is there.`;
  const { tool, preset, action, why, answer } = await endedCall(db, account, after.id);
  if (answer.state === 'done') {
    answers.add(account.id, answer.text);
    used({ kind: 'used', id: after.id, name: tool, preset, does: why });
  }
  return `I accepted ${action}. ${toolText(tool, answer)}\nGo on from there: what matters in it, for what I asked.`;
}

/** Told with a recorded message: its answer is heard as well as read. */
const ALOUD_NOTE =
  '\n[Said aloud. Your answer is written, then read to them: plain sentences first; what is only for the eyes, a table or a drawing, is not read.]';

/** What was proposed in a conversation and still waits, the latest first: a yes in words is enough. */
async function proposedIn(
  db: Database,
  account: Account,
  spaceId: string,
  before: { shown: Shown[] }[],
): Promise<string[]> {
  const shown = before.flatMap((m) => m.shown.flatMap((s) => (s.kind === 'change' ? [s.id] : [])));
  if (!shown.length) return [];
  return (await listChanges(db, account, spaceId, { state: 'proposed', limit: 50 }))
    .filter((c) => shown.includes(c.id))
    .map(
      (c) =>
        `- change ${c.id}: ${c.ops.map((o) => o.op).join(', ')}${c.said ? ` (${c.said.slice(0, 200)})` : ''}`,
    );
}

/** One message of the person and Trame's answer, told as it comes, kept at the end. */
export async function talk(
  deps: AssistantDeps,
  account: Account,
  spaceId: string,
  input: unknown,
  tell: (event: TalkEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const parsed = TalkInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_talk', 400);
  const { text, on, timeZone, after, spoken } = parsed.data;
  const files = parsed.data.files.map((f) => ({ kind: 'file' as const, ...f }));
  const { db } = deps;
  const turn: Turn = {
    account,
    space: await spaceFor(db, account, spaceId),
    via: 'chat',
    timeZone,
  };
  await (await aiOf(deps, account.id)).check();
  const worked: Shown[] = [];
  const asked = after ? await accepted(db, account, after, (s) => worked.push(s)) : text;
  const { id, title } = await openTalk(db, turn, parsed.data.talk, text || (files[0]?.name ?? ''));
  tell({ type: 'talk', id, title });
  const waits = waitingIn(account.id, id);
  turn.talk = id;
  // Its own mark for each message: a yes comes in a later one than the question.
  turn.id = `${id}:${randomUUID()}`;
  const before = parsed.data.talk === id ? await readTalk(db, account, id) : [];
  await keep(db, account, id, [{ who: 'person', text, shown: files, spoken }]);
  const answer = written(tell);
  const { shown } = answer;
  for (const s of worked) answer.listen({ type: 'shown', shown: s });
  turn.drawn = (wanted) => {
    for (const s of [...before.flatMap((m) => m.shown), ...shown].reverse())
      if (s.kind === 'visual' && s.id === wanted) return s.visual;
    // Or a diagram written in an answer.
    const body = before.flatMap((m) => picturesIn(m.text)).find((p) => p.id === wanted)?.body;
    return body === undefined ? undefined : { kind: 'document', title: '', body };
  };
  const looked = parsed.data.drawing;
  const seen = looked ? turn.drawn(looked) : undefined;
  turn.given = new Set(
    [...before.flatMap((m) => m.shown), ...files].flatMap((s) => (s.kind === 'file' ? [s.id] : [])),
  );
  const proposed = await proposedIn(db, account, turn.space.id, before);
  turn.said = [...before.filter((m) => m.who === 'person').map((m) => m.text), text].join('\n');
  const earlier = drawnIn(before.flatMap((m) => m.shown));
  turn.earlier = () => [...drawnIn(shown, true), ...earlier];
  turn.craft = craft(account, timeZone, [
    ...before.slice(-MEMORY).map((m) => m.text),
    `${asked}${givenWords(files)}`,
  ]);
  try {
    await work(
      deps,
      turn,
      'text',
      [
        await instructionsOf(deps, turn, 'text', on),
        ...(waits.length
          ? [
              'Asked in this conversation and still waiting for their yes. If this message agrees, confirm it with its code, never ask manage again; if it refuses, confirm with answer no:',
              ...waits,
            ]
          : []),
        ...(proposed.length
          ? [
              'Proposed in this conversation and still waiting for their word. If this message clearly agrees to one, accept it with decide, never propose it again; if it refuses, refuse it; if it speaks of something else, leave it:',
              ...proposed,
            ]
          : []),
      ].join('\n'),
      [
        ...before.slice(-MEMORY).map((m): Item => ({
          kind: 'said',
          who: m.who,
          text: `${unplaced(m.text)}${recall(m.shown)}${givenWords(m.shown, 3000)}`,
        })),
        {
          kind: 'said',
          who: 'person',
          text: `${asked}${spoken ? ALOUD_NOTE : ''}${givenWords(files)}${looked && seen ? inSight(looked, seen) : ''}`,
        },
      ],
      answer.listen,
      signal,
    );
    const followed = await noteWork(deps, turn, asked, answer.text(), latest(shown));
    if (followed) answer.listen({ type: 'shown', shown: followed });
  } finally {
    const page = latest(shown).find((s) => s.kind === 'browser');
    if (page) await deps.letGo?.(account, id, Boolean(page.wait)).catch(() => undefined);
    // Stopped or failed, what was said and done stays: the person saw it.
    await keep(db, account, id, [
      {
        who: 'trame',
        text: answer.text(),
        shown: latest(shown),
      },
    ]);
  }
}
