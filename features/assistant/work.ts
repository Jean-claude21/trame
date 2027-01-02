import { COMPUTE } from './computing.ts';
import { AppError } from '@trame/platform';
import { problemsIn, problemOf, writtenDrawings } from '@trame/render';
import { inCalendar } from '@trame/connector';
import { aiOf } from './own.ts';
import { reread } from './rereading.ts';
import { BROWSE, DRAW } from './domain-tools.ts';
import {
  type Item,
  type TalkEvent,
  type Shown,
  MAX_STEPS,
  BROWSE_STEPS,
  type Brain,
} from './domain.ts';
import {
  type AssistantDeps,
  type Turn,
  toolsFor,
  LOOKING,
  results,
  atWork,
  CALENDAR,
  latest,
} from './turn.ts';
import { doTool } from './gesture.ts';

/** Thinks and acts until there is nothing left to do; every step is paid as it goes. */
export async function work(
  deps: AssistantDeps,
  turn: Turn,
  mode: 'text' | 'alone',
  instructions: string,
  items: Item[],
  tell: (event: TalkEvent) => void,
  signal?: AbortSignal,
  also: string[] = [],
): Promise<{ text: string; shown: Shown[] }> {
  const { db } = deps;
  const ai = await aiOf(deps, turn.account.id);
  const { brain } = ai;
  if (!brain) throw new AppError('assistant_unavailable', 409);
  const tools = turn.looks
    ? [...toolsFor('text').filter((t) => LOOKING.has(t.name)), turn.looks.own.def]
    : [
        ...toolsFor(mode).filter(
          (t) =>
            (t.name !== BROWSE.name || deps.browse) && (t.name !== COMPUTE.name || deps.computer),
        ),
        ...(mode === 'alone' ? toolsFor('text').filter((t) => also.includes(t.name)) : []),
      ];
  const said: string[] = [];
  const shown: Shown[] = [];
  const pages = new Set<string>();
  let again = false;
  let figures = false;
  // Going through a site takes more gestures than anything else.
  let most = MAX_STEPS;
  for (let step = 0; step < most; step++) {
    await ai.check();
    const thought = await brain.think({
      instructions,
      items,
      tools,
      // The last step may only speak: it says where things are.
      quiet: step === most - 1,
      cacheKey: `trame-${mode}-${turn.account.id.slice(0, 8)}`,
      onText: (delta) => tell({ type: 'text', delta }),
      signal,
    });
    await ai.pay(thought.cost);
    if (turn.craft) turn.craft.cost += thought.cost;
    if (thought.text.trim()) {
      const [whole, cost] = await mended(brain, thought.text.trim(), tell, signal);
      await ai.pay(cost);
      const text = thought.calls.length
        ? whole
        : await reread(deps, turn, ai, whole, shown, tell, signal);
      const made = mode === 'text' ? await drawWritten(deps, turn, text, shown, tell) : null;
      said.push(made?.text ?? text);
      const missing =
        made?.missing ??
        // On a call, what is not on the screen is nowhere.
        (turn.via === 'voice' && figures && !results(shown).length && !/```|^\|/m.test(text)
          ? 'you read figures as a chart, and no chart was made. If your words announce one,'
          : null);
      if (missing && !thought.calls.length && !again && step < MAX_STEPS - 1) {
        again = true;
        tell({ type: 'step' });
        items.push(...thought.kept.map((item): Item => ({ kind: 'kept', item })));
        items.push({
          kind: 'said',
          who: 'person',
          text: `[From Trame, not from the person: ${missing} call draw now. Then add one sentence at most, without saying again what you wrote.]`,
        });
        continue;
      }
    }
    if (!thought.calls.length) break;
    tell({ type: 'step' });
    items.push(...thought.kept.map((item): Item => ({ kind: 'kept', item })));
    // Reads may go together; writes keep their order, one Change after the other.
    for (const call of thought.calls) {
      tell({
        type: 'work',
        tool: call.name,
        ...(call.args.tool && ['tools', 'use_tool'].includes(call.name)
          ? { service: await atWork(db, turn.account, call.args) }
          : call.name === 'manage' && inCalendar(call.args.action)
            ? { service: CALENDAR }
            : {}),
      });
      const done = await doTool(
        deps,
        { ...turn, show: (shown) => tell({ type: 'shown', shown }) },
        call.name,
        call.args,
      );
      deps.onTool?.(call.name, call.args, done.text);
      if (call.name === BROWSE.name) {
        most = BROWSE_STEPS;
        // Only the page in front is kept whole: the ones before cost as much at each thought.
        for (const i of items)
          if (i.kind === 'result' && pages.has(i.id) && i.text.length > 400)
            i.text = `${i.text.split('\n')[0]}\n[left since]`;
        pages.add(call.id);
      }
      if (call.name !== DRAW.name) turn.craft?.read.push(done.text.slice(0, 6000));
      for (const s of done.shown) {
        shown.push(s);
        tell({ type: 'shown', shown: s });
      }
      // Figures read « as a chart » look drawn already to the one who asked for them.
      const bare = mode === 'text' && call.name === 'find' && call.args.chart;
      if (bare) figures = true;
      items.push({
        kind: 'result',
        id: call.id,
        text: bare
          ? `${done.text}\n[Figures only: no chart is on their screen until you call draw.]`
          : done.text,
      });
    }
    // A question ends the answer: the next words are the person's.
    if (shown.some((s) => s.kind === 'visual' && s.visual.kind === 'question')) break;
  }
  return { text: mode === 'alone' ? (said.at(-1) ?? '') : said.join('\n\n'), shown: latest(shown) };
}

/** Tries at correcting one piece before its own words are left to stand for it. */
const MENDS = 2;

/**
 * An answer whose diagrams and formulas can all be drawn: one that cannot is given back with what its
 * reader says, alone, and takes its place once right. The person sees its words meanwhile.
 */
async function mended(
  brain: Brain,
  text: string,
  tell: (event: TalkEvent) => void,
  signal?: AbortSignal,
): Promise<[text: string, cost: number]> {
  let cost = 0;
  for (const { lang, source, problem } of await problemsIn(text)) {
    let [tried, wrong] = [source, problem];
    for (let i = 0; i < MENDS; i++) {
      const thought = await brain
        .think({
          instructions: `Correct this ${lang} block so that its reader takes it, changing nothing of what it says. Answer with the corrected block alone, no fence, no comment.`,
          items: [{ kind: 'said', who: 'person', text: `${tried}\n\nThe reader says: ${wrong}` }],
          tools: [],
          cacheKey: `trame-mend-${lang}`,
          signal,
        })
        .catch(() => null);
      if (!thought) break;
      cost += thought.cost;
      tried = thought.text.trim().replace(/^```[\w-]*\n|\n```$/g, '');
      const still = tried ? await problemOf(lang, tried) : 'empty';
      if (still === null) {
        text = text.replace(source, () => tried);
        tell({ type: 'mended', from: source, to: tried });
        break;
      }
      wrong = still;
    }
  }
  return [text, cost];
}

/**
 * A drawing written out in the answer is made for real, and its notation leaves the words. `missing`
 * says what could not be.
 */
async function drawWritten(
  deps: AssistantDeps,
  turn: Turn,
  text: string,
  shown: Shown[],
  tell: (event: TalkEvent) => void,
): Promise<{ text: string; missing: string | null }> {
  let missing: string | null = null;
  for (const { block, id, visual } of writtenDrawings(text)) {
    text = text.replace(block, () => '').trim();
    tell({ type: 'mended', from: block, to: '' });
    if (id && shown.some((s) => s.kind === 'visual' && s.id === id)) continue;
    const what = visual ?? (id ? turn.drawn?.(id) : undefined);
    const done =
      what && (await doTool(deps, turn, DRAW.name, { ...(id ? { id } : {}), visual: what }));
    for (const s of done?.shown ?? []) {
      shown.push(s);
      tell({ type: 'shown', shown: s });
    }
    if (!done?.shown.length)
      missing = `${done?.text ?? 'a drawing was named but never made.'} Nothing shows:`;
  }
  return { text, missing };
}
