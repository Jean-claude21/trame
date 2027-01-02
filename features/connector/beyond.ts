import type { Account } from '@trame/accounts';
import { describeAbilities } from '@trame/abilities';
import { listTools, callTool as callOutside, toolText } from '@trame/tools';
import { confirm, manage } from './manage.ts';
import { heldCall } from './confirm.ts';
import { type ConnectorDeps, type Person, setApart, APART, spaceOf } from './person.ts';
import { type ToolResult, fail, text } from './answer.ts';

/** What goes past entries: the console's own actions, a yes, the services the person connected. */
export async function beyond(
  deps: ConnectorDeps,
  account: Account,
  person: Person,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const { db } = deps;
  const said = ({ text: words, failed }: { text: string; failed?: boolean }) =>
    failed ? fail(words) : text([words]);
  const reading = person.access === 'read';
  const asker = {
    client: person.client,
    turn: person.turn,
    timeZone: person.timeZone,
    ...(reading || person.via === 'routine' ? { only: 'reads' as const } : {}),
  };
  if (name === 'tools' || name === 'use_tool') {
    if (!deps.tools || !person.outside || person.key)
      return fail(
        `${person.client} may not use the outside tools. The person can allow it in Settings › Access.`,
      );
    if (name === 'tools')
      return text([(await describeAbilities(db, account, args, deps.tools)).text]);
    const wanted = String(args.tool ?? '')
      .trim()
      .toLowerCase();
    const tool = (await listTools(db, account)).find(
      (t) => t.id === wanted || t.name.toLowerCase() === wanted,
    );
    const known = tool && deps.tools.offered.find((o) => o.address === tool.address)?.carrier;
    // A catalogue's one action reads or acts: the service says which, for each call (spec 083).
    if (
      reading &&
      known?.action !== args.action &&
      !tool?.actions.find((a) => a.name === args.action)?.reads
    )
      return fail(`${person.client} may only read.`);
    const answer = await callOutside(db, deps.tools, account, args, {
      via: 'chat',
      readsOnly: reading,
    });
    if (answer.state === 'waiting')
      heldCall(answer.id, {
        account: account.id,
        said: `${String(args.action)} in ${String(args.tool)}`,
        turn: person.turn,
      });
    return text([
      toolText(String(args.tool), answer),
      answer.state === 'waiting' &&
        `Ask them, stop there; after their yes: confirm {code:"${answer.id}"}.`,
    ]);
  }
  if (name === 'confirm') {
    if (setApart(person) && !person.outside) return fail(APART(person));
    return said(await confirm(deps, account, asker, args));
  }
  if (setApart(person)) return fail(APART(person));
  // A model often names the space beside the rest: what it wrote there is what it is about.
  const named = (args.input as { space?: unknown } | undefined)?.space ?? args.space;
  const space = await spaceOf(db, account, named, person);
  return said(await manage(deps, account, space, asker, args));
}
