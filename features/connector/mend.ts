import { withAccount, type Database } from '@trame/platform';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const HELD = ['entries', 'types', 'apps', 'views', 'files', 'skills', 'routines', 'changes'];

/**
 * Ids said by an assistant, a letter of which was copied wrong (spec 072): one that names nothing the
 * person can reach means the only thing that starts the same. What is still unclear stays as said, and
 * is refused where it is used; every right is checked on the id that comes out.
 */
export async function mendIds<T>(db: Database, accountId: string, said: T): Promise<T> {
  const ids = new Set<string>();
  const made = new Set<string>();
  const walk = (value: unknown): void => {
    if (typeof value === 'string') {
      if (UUID.test(value)) ids.add(value.toLowerCase());
    } else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') {
      const { op, id } = value as { op?: unknown; id?: unknown };
      // An id given to what is being made names nothing yet.
      if (/\.create$/.test(String(op)) && typeof id === 'string') made.add(id.toLowerCase());
      Object.values(value).forEach(walk);
    }
  };
  walk(said);
  const asked = [...ids].filter((id) => !made.has(id)).slice(0, 500);
  if (!asked.length) return said;
  const near = await withAccount(db, accountId, async (c) => {
    const from = asked.map((id) => `${id.slice(0, 8)}-0000-0000-0000-000000000000`);
    const to = asked.map((id) => `${id.slice(0, 8)}-ffff-ffff-ffff-ffffffffffff`);
    return (
      await c.query<{ id: string }>(
        `with span as (select * from unnest($1::uuid[], $2::uuid[]) as s (a, z))
         ${HELD.map((t) => `select h.id from span join ${t} h on h.id between span.a and span.z`).join(' union ')}`,
        [from, to],
      )
    ).rows.map((r) => r.id);
  });
  const real = new Set(near);
  const right = new Map<string, string>();
  for (const id of asked) {
    if (real.has(id)) continue;
    const same = near.filter((n) => n.startsWith(id.slice(0, 8)));
    if (same.length === 1) right.set(id, same[0]!);
  }
  if (!right.size) return said;
  const put = (value: unknown): unknown =>
    typeof value === 'string'
      ? (right.get(value.toLowerCase()) ?? value)
      : Array.isArray(value)
        ? value.map(put)
        : value && typeof value === 'object'
          ? Object.fromEntries(
              Object.entries(value).map(([k, v]) => [right.get(k.toLowerCase()) ?? k, put(v)]),
            )
          : value;
  return put(said) as T;
}
