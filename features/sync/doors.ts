import { randomUUID } from 'node:crypto';
import { withSystem } from '@trame/platform';
import type { Translation } from './domain.ts';
import type { Follow, SyncDeps } from './engine.ts';

/** A door a service knocks on is renewed this long before it closes. */
const RENEW_BEFORE = 2 * 86_400_000;
const HOOK_CONTEXT = 'follow-hook';

/** Asks the service to say when something changes: nothing polls (REGLES §2). */
export async function openDoor(
  deps: SyncDeps,
  row: Follow,
  way: Translation,
  access: string,
  now: number,
): Promise<void> {
  // Nobody outside can reach a private address.
  if (!way.watch || !deps.vault || !deps.publicUrl.startsWith('https://')) return;
  if (row.channelExpires && row.channelExpires.getTime() - now > RENEW_BEFORE) return;
  const channel = randomUUID();
  try {
    const { resource, expiresAt } = await way.watch(access, {
      channel,
      token: deps.vault.seal(row.id, HOOK_CONTEXT),
      address: `${deps.publicUrl}/v1/calendar/hook`,
    });
    await withSystem(deps.db, (c) =>
      c.query(
        `update follows set channel = $2, channel_resource = $3, channel_expires = $4
         where id = $1`,
        [row.id, channel, resource, new Date(expiresAt)],
      ),
    );
    await closeDoor(deps, row);
  } catch (error) {
    // Without it, the list still follows when it is opened, when something is written here, and each hour.
    deps.onError?.(error);
  }
}

export async function closeDoor(deps: SyncDeps, row: Follow): Promise<void> {
  const tool = deps.tools.find((t) => t.id === row.tool);
  if (!tool?.translation.unwatch || !row.channel || !row.channelResource) return;
  try {
    const access = await tool.access(row.accountId);
    await tool.translation.unwatch(access, { channel: row.channel, resource: row.channelResource });
  } catch {
    // It closes by itself in the end.
  }
}

/** The follow a knock is for; the seal is read before anything touches the base. */
export function followOfHook(deps: SyncDeps, tool: string, headers: Headers): string | null {
  const token = deps.tools.find((t) => t.id === tool)?.translation.hookToken?.(headers);
  if (!token || !deps.vault) return null;
  try {
    return deps.vault.open(token, HOOK_CONTEXT);
  } catch {
    return null;
  }
}
