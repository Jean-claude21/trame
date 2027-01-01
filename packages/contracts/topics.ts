/**
 * The collections an app shows: its own, and those kept elsewhere that one of its views names
 * (spec 111). Shown in several places, a collection is still one: nothing is copied.
 */
export function typesOfApp<T extends { id: string; appId: string | null }>(
  appId: string,
  types: T[],
  views: { appId: string | null; filter: { types?: string[] | undefined } }[],
): T[] {
  const named = new Set(views.flatMap((v) => (v.appId === appId ? (v.filter.types ?? []) : [])));
  return [
    ...types.filter((t) => t.appId === appId),
    ...types.filter((t) => t.appId !== appId && named.has(t.id)),
  ];
}
