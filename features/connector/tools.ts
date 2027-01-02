import { AppError } from '@trame/platform';
import { mendIds } from './mend.ts';
import { accountById, type Account } from '@trame/accounts';
import { INSTRUCTIONS, TOOLS } from './domain-tools.ts';
import { TOOLS_TOOL, USE_TOOL, reachOf, REACH } from '@trame/tools';
import { planSays } from './topics.ts';
import type { ConnectorDeps, Person, Asked } from './person.ts';
import { type ToolResult, fail } from './answer.ts';
import { beyond } from './beyond.ts';
import { findTool, countTool } from './tool-find.ts';
import { showTool } from './tool-show.ts';
import { writeTool, decideTool } from './tool-write.ts';
import { scheduleTool, habitTool, skillTool, uploadTool } from './tool-others.ts';

export { INSTRUCTIONS, TOOLS };

/** The two gestures over outside tools, as the connector lists them (spec 081). */
const OUTSIDE = [TOOLS_TOOL, USE_TOOL].map(({ name, description, schema }) => ({
  name,
  title: name === 'tools' ? 'Outside tools' : 'Use an outside tool',
  description,
  inputSchema: schema,
  annotations: name === 'tools' ? { readOnlyHint: true } : { openWorldHint: true },
}));

/** What one door offers: a program files entries only, outside tools need the person's word (081). */
export const toolsOf = (deps: Pick<ConnectorDeps, 'tools'>, person: Person) => [
  ...TOOLS.filter(
    (t) =>
      !person.key ||
      !['manage', 'confirm', 'shape', 'schedule', 'decide', 'habit'].includes(t.name),
  ),
  ...(deps.tools && person.outside && !person.key ? OUTSIDE : []),
];

/** The same, where each outside tool of this person says what it covers (spec 085). */
export async function toolsListed(deps: ConnectorDeps, person: Person) {
  const all = toolsOf(deps, person);
  const account = await accountById(deps.db, person.id);
  if (!deps.tools || !account || !all.some((t) => t.name === TOOLS_TOOL.name)) return all;
  const reach = await reachOf(deps.db, account, deps.tools.offered);
  return all.map((t) =>
    t.name === TOOLS_TOOL.name && reach.length
      ? { ...t, description: `${t.description}\n${REACH}\nConnected now:\n${reach.join('\n')}` }
      : t,
  );
}

/** Runs one tool for the person; errors come back as text the assistant can act on. */
export async function callTool(
  deps: ConnectorDeps,
  person: Person,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const account = await accountById(deps.db, person.id);
  if (!account) return fail('This account no longer exists.');
  try {
    return await run(deps, account, person, name, args);
  } catch (error) {
    const plan = error instanceof AppError && planSays(error);
    if (plan) return fail(plan);
    if (error instanceof AppError)
      return fail(
        `Refused: ${error.code}${
          error.details && Object.keys(error.details).length
            ? ` ${JSON.stringify(error.details)}`
            : ''
        }${
          error.code === 'value_unknown_field'
            ? '. That collection has no such field. If what they say deserves one, propose it with shape, in one list: type.update with the field added, then entry.update (or entry.create) that fills it.'
            : name === 'shape' || name === 'remember'
              ? '. Nothing was written. Put that one thing right and send the whole list again now; tell the person it could not be done only after a second refusal of the same kind.'
              : ''
        }`,
      );
    // An id that is none (« ? ») is the assistant's slip: it is told, the conversation goes on.
    const slip = error as { code?: string; message?: string };
    if (slip.code === '22P02' && slip.message?.includes('uuid'))
      return fail(
        `Refused: ${slip.message.split(': ').at(-1)} is not an id. Nothing was written. Use an id read in an answer, or read again to find it.`,
      );
    throw error;
  }
}

async function run(
  deps: ConnectorDeps,
  account: Account,
  person: Person,
  name: string,
  given: Record<string, unknown>,
): Promise<ToolResult> {
  const { db } = deps;

  // A program never slips; an assistant copies long ids by hand.
  const args = person.key ? given : await mendIds(db, account.id, given);
  // A program files entries in the apps it was given: never structure, routines or decisions.
  if (person.key && ['shape', 'schedule', 'decide'].includes(name))
    return fail(
      `${person.client} has a key: it may read and write entries in its apps, never ${name}.`,
    );
  if (['manage', 'confirm', 'tools', 'use_tool'].includes(name))
    return beyond(deps, account, person, name, given);
  // remember and upload are checked app by app below.
  const writes = ['shape', 'decide', 'schedule'];
  if (writes.includes(name) && person.access === 'read')
    return fail(
      `${person.client} may only read in Trame. The person can change this in Settings › Access.`,
    );
  const tool = TOOL[name];
  return tool ? tool({ deps, account, person, name, args }) : fail(`Unknown tool: ${name}.`);
}

const TOOL: Record<string, (asked: Asked) => Promise<ToolResult>> = {
  find: findTool,
  count: countTool,
  show: showTool,
  remember: writeTool,
  shape: writeTool,
  schedule: scheduleTool,
  habit: habitTool,
  skill: skillTool,
  upload: uploadTool,
  decide: decideTool,
};
