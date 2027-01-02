import type { Structure, Type } from '@/shared/data/shapes.ts';
import * as m from '@/paraglide/messages.js';

/** Collections as options of a `<select>`, under their app; those on their own come last. */
export function TypeOptions({
  structure,
  types,
}: Readonly<{ structure: Structure; types: Type[] }>) {
  const options = (list: Type[]) =>
    list.map((t) => (
      <option key={t.id} value={t.id}>
        {t.name}
      </option>
    ));
  const apps = structure.apps
    .map((app) => ({ app, list: types.filter((t) => t.appId === app.id) }))
    .filter((g) => g.list.length);
  const alone = types.filter((t) => !structure.apps.some((a) => a.id === t.appId));
  // One place only: a heading would say nothing.
  if (apps.length + (alone.length ? 1 : 0) < 2) return <>{options(types)}</>;
  return (
    <>
      {apps.map(({ app, list }) => (
        <optgroup key={app.id} label={app.name}>
          {options(list)}
        </optgroup>
      ))}
      {alone.length ? <optgroup label={m.types_alone()}>{options(alone)}</optgroup> : null}
    </>
  );
}
