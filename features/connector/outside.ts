import type { Database } from '@trame/platform';
import { runsAMonth, limitFor, waysOf } from '@trame/contracts';
import type { Account } from '@trame/accounts';
import { readStructure } from '@trame/structure';
import { lenientWhen, lenientWhat } from './lenient.ts';
import { countDevices } from '@trame/devices';
import { RoutineWhen, RoutineWhat, byService, listRoutines, validTimeZone } from '@trame/routines';
import { proveBring } from '@trame/services';
import { listTools, HOUSE } from '@trame/tools';
import { ruleGap, levelHeld } from './rule-said.ts';
import type { ConnectorDeps, Person } from './person.ts';
import { type ToolResult, fail } from './answer.ts';

/** The connected tool a routine uses and the collection it fills, said by their names (spec 092). */
export async function toolNamed(
  db: Database,
  account: Account,
  what: unknown,
  spaceId?: string,
): Promise<unknown> {
  const said = what as
    { kind?: string; tool?: unknown; type?: unknown; of?: unknown; steps?: unknown } | undefined;
  if (said?.kind === 'rule') {
    // Each step keeps its tool by id: a tool renamed later is still the one the person agreed to.
    const tools = Array.isArray(said.steps) ? await listTools(db, account) : [];
    const steps = (Array.isArray(said.steps) ? said.steps : []).map((step: { tool?: unknown }) => {
      const tool = tools.find((t) => [t.id, t.name.toLowerCase()].includes(String(step.tool).trim().toLowerCase())); // prettier-ignore
      return tool ? { ...step, tool: tool.id } : step;
    });
    return { ...said, ...(said.steps ? { steps } : {}) };
  }
  if (!said || !['bring', 'act'].includes(String(said.kind))) return what;
  const is = (one: { id: string; name: string }, called: unknown) =>
    [one.id, one.name.toLowerCase()].includes(String(called).trim().toLowerCase());
  const tool = (await listTools(db, account)).find((t) => is(t, said.tool));
  const type =
    said.type && spaceId
      ? (await readStructure(db, account, spaceId)).types.find((t) => is(t, said.type))
      : undefined;
  return { ...said, ...(tool ? { tool: tool.id } : {}), ...(type ? { type: type.id } : {}) };
}

/** What a routine at work with Trame's own services should cost, and the limit it gets if none is said. */
async function costAhead(
  db: Database,
  account: Account,
  what: { tool: string; action: string; monthly?: number | undefined },
  routine: Record<string, unknown> | undefined,
): Promise<{ limit: number; said: string } | null> {
  const when = RoutineWhen.safeParse(routine?.when);
  const tool = (await listTools(db, account)).find((t) => t.id === what.tool);
  const action = tool?.address === HOUSE && tool.actions.find((a) => a.name === what.action);
  const one = action && (action.price ?? action.upTo);
  if (!one || !when.success) return null;
  const month = one * runsAMonth(when.data);
  const limit = what.monthly ?? limitFor(month);
  return {
    limit,
    said: `It takes from the person’s services credit about ${month / 1e6} € a month (${one / 1e6} € a run, nothing when it fails), and stops at ${limit} €. Tell them.`,
  };
}

/**
 * Routines that would use the person's services (spec 092): only for an assistant allowed outside, and
 * proved on the service first. A refusal to give back, or what the proof showed.
 */
export async function servicesProved(
  deps: ConnectorDeps,
  account: Account,
  person: Person,
  spaceId: string,
  ops: unknown[],
): Promise<{ refused?: ToolResult; said: string[] }> {
  type Holder = Record<string, unknown>;
  const said: string[] = [];
  for (const op of ops as { op?: string; routine?: Holder; values?: Holder }[]) {
    const holder =
      op.op === 'routine.create' ? op.routine : op.op === 'routine.update' ? op.values : null;
    const parsed = RoutineWhat.safeParse(holder?.what);
    if (!parsed.success || !byService(parsed.data)) continue;
    if (!deps.tools || !person.outside || person.key)
      return {
        refused: fail(
          `${person.client} may not use the outside tools. The person can allow it in Settings › Access.`,
        ),
        said,
      };
    if (parsed.data.kind === 'rule') {
      const on = (holder?.when as { on?: string } | undefined)?.on;
      const kept =
        op.op === 'routine.update'
          ? (await listRoutines(deps.db, account, spaceId)).find((r) => r.id === String(op.routine))
          : undefined;
      const wrong = ruleGap(holder as { what: Record<string, unknown> }, parsed.data, on ?? (kept?.when as { on?: string } | undefined)?.on); // prettier-ignore
      if (wrong) return { refused: fail(wrong), said };
      const level = levelHeld(
        holder as { what: Record<string, unknown> },
        kept?.what.kind === 'rule' ? kept.what.level : 'ask',
      );
      if (level) said.push(level);
      if (on === 'press')
        said.push(
          'Once they say yes, this button is on each entry its conditions meet: nothing to try, nothing to turn on. What it sends is shown to them each time before it leaves.',
        );
      else if (op.op === 'routine.create')
        said.push(
          'It is off. In this same answer: try it (manage routine_try), ask for it to be turned on with schedule {routine, values:{paused:false}}, which waits for their yes, and tell them in one or two sentences what it would have caught. Their one yes starts it: then decide.',
        );
      continue;
    }
    const what = parsed.data as Extract<RoutineWhat, { kind: 'bring' | 'act' }>;
    // Told as it is: an assistant that promised more sends it again whole.
    if (what.kind === 'act')
      said.push(
        what.after
          ? `Once done, its entry changes: ${JSON.stringify(what.after.values)}.`
          : 'Once done, NO entry changes. If they asked for one to change, this is wrong: refuse it (decide) and send it again with after inside what.',
      );
    const cost = await costAhead(deps.db, account, what, op.routine);
    if (cost && holder && what.monthly === undefined)
      holder.what = { ...(holder.what as object), monthly: cost.limit };
    if (cost) said.push(cost.said);
    if (parsed.data.kind !== 'bring') continue;
    const { tell } = parsed.data;
    const where = holder?.where;
    said.push(
      tell
        ? `They are told only of rows where ${tell.field} ${tell.op} ${JSON.stringify(tell.value ?? null)}.`
        : !where || where === 'space'
          ? 'Rows come in silently: they are NEVER told, whatever the value.'
          : 'They are told at EVERY new row, whatever its value. If they asked to be told on a condition, this is wrong: refuse it (decide) and send it again with tell inside what.',
    );
    const zone = holder?.timeZone;
    const proof = await proveBring(
      { db: deps.db, tools: deps.tools },
      account,
      spaceId,
      parsed.data,
      {
        via: 'chat',
        timeZone: typeof zone === 'string' && validTimeZone(zone) ? zone : 'Europe/Paris',
      },
    );
    if (proof.wrong)
      return {
        refused: fail(`Nothing was proposed. ${proof.wrong}\nPut it right and send it again now.`),
        said,
      };
    said.push(proof.said);
  }
  return { said };
}

/** A routine as the assistant said it, sent where the person receives things (spec 069). */
export async function reaching(
  db: Database,
  account: Account,
  said: unknown,
  within = false,
  spaceId?: string,
) {
  const { when, what: asked, after, where, timeZone } = (said ?? {}) as Record<string, unknown>;
  // Written beside the action rather than in it, what follows it would be lost without a word.
  const what =
    after && asked && typeof asked === 'object' && !('after' in asked)
      ? { ...asked, after }
      : asked;
  const kind = (what as { kind?: string } | undefined)?.kind;
  const ways = waysOf(where as string | string[] | undefined);
  const none = !ways.length;
  // What a routine writes stays in the space: it says no channel.
  const silent =
    kind === 'create' ||
    kind === 'copy' ||
    ((kind === 'tidy' || (kind === 'bring' && !(what as { tell?: unknown }).tell)) && none);
  return {
    when: lenientWhen(when),
    what: await toolNamed(db, account, lenientWhat(what), spaceId),
    ...(silent
      ? {}
      : {
          // A reminder in the chat would reach nobody: within a whole proposal, it goes where it is seen.
          where:
            (none || (within && ways.join() === 'chat' && kind !== 'skill') ? undefined : where) ??
            (kind === 'skill' ? 'chat' : (await countDevices(db, account)) ? 'device' : 'email'),
        }),
    ...(typeof timeZone === 'string' ? { timeZone } : {}),
  };
}
