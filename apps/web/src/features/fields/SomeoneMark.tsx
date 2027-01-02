import { initialsOf } from '@trame/contracts';
import { titleOf } from '@/shared/words/format.ts';
import type { Entry, Field } from '@/shared/data/shapes.ts';
import { useCover } from './Cards.tsx';

/** Someone in a list of people or businesses (spec 142): their photo when there is one, else initials. */
export function SomeoneMark({ entry, fields }: Readonly<{ entry: Entry; fields: Field[] }>) {
  const photo = useCover()(
    fields.filter((f) => f.kind === 'file'),
    entry,
  )?.src;
  return (
    <span className="hmark who" aria-hidden="true">
      {photo ? <img src={photo} alt="" loading="lazy" /> : initialsOf(titleOf(entry))}
    </span>
  );
}
