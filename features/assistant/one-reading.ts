import { AppError } from '@trame/platform';
import { aiOf } from './own.ts';
import type { ToolDef } from './domain.ts';
import type { AssistantDeps } from './turn.ts';

/** One reading with one gesture to answer by (spec 101): no tool of Trame, and its words are not kept. */
export async function readAlone(
  deps: AssistantDeps,
  ask: {
    accountId: string;
    instructions: string;
    text: string;
    tool: ToolDef;
    /** Much to weigh at once: the strong AI answers at once. */
    hard?: boolean;
    /** Told what each look cost. */
    onCost?: (cost: number) => void;
  },
): Promise<Record<string, unknown> | null> {
  const ai = await aiOf(deps, ask.accountId);
  if (!ai.brain) throw new AppError('assistant_unavailable', 409);
  const needed = (ask.tool.schema as { required?: string[] }).required ?? [];
  const strong = ai.strong ?? ai.brain;
  // One climb at most: an answer that does not fit is asked once of the strong one.
  for (const brain of ask.hard ? [strong] : [ai.brain, strong]) {
    await ai.check();
    const thought = await brain.think({
      instructions: ask.instructions,
      items: [{ kind: 'said', who: 'person', text: ask.text }],
      tools: [ask.tool],
      cacheKey: `trame-read-${ask.tool.name}`,
    });
    await ai.pay(thought.cost);
    ask.onCost?.(thought.cost);
    const given = thought.calls.find((c) => c.name === ask.tool.name)?.args;
    if (given && needed.every((key) => given[key] !== undefined && given[key] !== null))
      return given;
  }
  return null;
}
