import { withSystem } from '@trame/platform';
import type { Asker } from './domain.ts';
import { runFollow } from './engine.ts';
import type { SyncDeps } from './kept.ts';

const HOUR = 3_600_000;
/** What was read less than this ago is not read again when a list is opened. */
const FRESH = '2 minutes';
/** What allows four reads a day while the person is away: the hour that passes just after is taken. */
const REST = '5 hours 50 minutes';

/**
 * Follows every write of a space, every opening of a list, and the hour. Nothing asks the base before
 * the hour strikes, and nothing at all when nobody follows anything (REGLES §2).
 */
export function startSync(deps: SyncDeps): {
  wrote: (space: string) => void;
  opened: (type: string, asker?: Asker) => void;
  stop: () => void;
} {
  const failed = (error: unknown) => deps.onError?.(error);
  const run = async (query: string, values: unknown[], asker?: Asker) => {
    const { rows } = await withSystem(deps.db, (c) => c.query<{ id: string }>(query, values));
    for (const { id } of rows) await runFollow(deps, id, asker);
    return rows.length;
  };
  const LIVE = "stopped_at is null and way <> 'copy'";
  // Those a service tells about are left alone, but for a door about to close.
  const due = `select id from follows where ${LIVE}
    and (channel_expires is null and tool <> all($1) or channel_expires < now() + interval '2 days')
    and (tool <> all($2) or coalesce(last_at, 'epoch') < now() - interval '${REST}')`;
  const rests = deps.tools.filter((t) => t.rests).map((t) => t.id);
  const told = deps.tools.filter((t) => t.own).map((t) => t.id);
  // Asleep until something is followed: the count is read once, at start, then kept by what is written.
  let some = true;
  let timer: ReturnType<typeof setTimeout>;
  const plan = () => {
    timer = setTimeout(() => void tick(), HOUR - (Date.now() % HOUR) + 1000);
    timer.unref();
  };
  const tick = async () => {
    if (some)
      some = await run(due, [told, rests])
        .then((n) => n > 0)
        .catch((error: unknown) => {
          failed(error);
          return true;
        });
    plan();
  };
  plan();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const soon = (key: string, query: string, values: unknown[], asker?: Asker) => {
    if (timers.has(key)) return;
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        run(query, values, asker).catch(failed);
      }, 1500),
    );
  };
  return {
    // Several writes in a row leave together.
    wrote: (space) => {
      some = true;
      soon(space, `select id from follows where space_id = $1 and ${LIVE} and sends`, [space]);
    },
    opened: (type, asker) =>
      soon(
        type,
        `select id from follows where type_id = $1 and ${LIVE}
           and coalesce(last_at, 'epoch') < now() - interval '${FRESH}'`,
        [type],
        asker,
      ),
    stop: () => {
      clearTimeout(timer);
      for (const t of timers.values()) clearTimeout(t);
    },
  };
}
