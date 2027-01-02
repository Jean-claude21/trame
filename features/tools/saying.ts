import type { Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { type OfferedTool, coversOf, type ToolAction, findActions } from './domain.ts';
import { listTools } from './application.ts';

/** Each open tool and what it covers, a line each: what every AI is told before it is asked anything. */
export async function reachOf(
  db: Database,
  account: Account,
  offered: OfferedTool[],
  among?: string[],
): Promise<string[]> {
  return (await listTools(db, account))
    .filter((t) => !t.paused && t.state === 'connected' && (among?.includes(t.id) ?? true))
    .map((t) => `- ${t.name}: ${coversOf(t, offered)}`);
}

/** A tool as it is shown while it works: its name and which one it is. */
export async function serviceNamed(db: Database, account: Account, named: string) {
  const wanted = named.trim().toLowerCase();
  const found = (await listTools(db, account)).find(
    (t) => t.id === wanted || t.name.toLowerCase() === wanted,
  );
  return found ? { name: found.name, preset: found.preset } : null;
}

/** What a call takes of the person's credit, for who proposes it. */
const priceWords = ({ price, upTo }: ToolAction) => {
  const euros = (micro: number) => `${micro / 1e6} € of their services credit`;
  return price ? `, costs ${euros(price)}` : upTo ? `, costs up to ${euros(upTo)}` : '';
};

/** The person's tools in words: all of them, or the closest actions of one. */
export async function describeTools(
  db: Database,
  account: Account,
  args: Record<string, unknown>,
  { offered = [], among }: { offered?: OfferedTool[]; among?: string[] | undefined } = {},
): Promise<string> {
  const all = (await listTools(db, account)).filter(
    (t) => !t.paused && (among?.includes(t.id) ?? true),
  );
  const wanted = typeof args.tool === 'string' ? args.tool.trim().toLowerCase() : '';
  if (!wanted)
    return all.length
      ? all
          .map(
            (t) =>
              `- ${t.name} (${t.state === 'connected' ? `${t.actions.length} actions` : 'the person must sign in again'}): ${coversOf(t, offered)}`,
          )
          .join('\n')
      : 'No tool is connected. The person connects them in Settings › Services.';
  const tool = all.find((t) => t.name.toLowerCase() === wanted || t.id === wanted);
  if (!tool) return `No tool named ${wanted}. Connected: ${all.map((t) => t.name).join(', ')}.`;
  const carries = (action: string) =>
    offered.some((o) => o.address === tool.address && o.carrier?.action === action);
  const usable = tool.actions.filter((a) => a.right !== 'no');
  const near = findActions(usable, typeof args.words === 'string' ? args.words : '');
  const shown = (near.length ? near : usable).slice(0, 8);
  return [
    `${tool.name}${tool.notes ? ` (${tool.notes})` : ''}:`,
    ...shown.map(
      (a) =>
        `- ${a.name} [${
          a.right === 'yes'
            ? 'goes at once'
            : carries(a.name)
              ? 'what only reads and is free goes at once, the rest waits for the person'
              : 'waits for the person'
        }${priceWords(a)}] ${a.description}\n  input: ${JSON.stringify(a.schema)}${Object.keys(a.fixed).length ? `\n  always sent: ${JSON.stringify(a.fixed)}` : ''}`,
    ),
    usable.length > shown.length
      ? `Others: ${usable
          .filter((a) => !shown.includes(a))
          .map((a) => a.name)
          .join(', ')}`
      : null,
    shown.some((a) => a.right === 'yes')
      ? 'To have its answer filed at set times: call it once now with use_tool, then schedule with what {kind:"bring", …}, never {kind:"ask"}.'
      : null,
    shown.some((a) => a.right !== 'yes')
      ? 'To have one of these done later, at a set hour: Trame does it then, even when the service itself only acts now. schedule with when {kind:"moments", moments:[{at}]} and what {kind:"act", …}, all of it written now. Never answer that it cannot be scheduled.'
      : null,
  ]
    .filter(Boolean)
    .join('\n');
}
