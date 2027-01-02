import { coverFields, type Names, type TableSettings } from '@trame/contracts';
import type { Entry, Type } from '@/shared/data/shapes.ts';
import { CardFields, Cover, useCover } from '@/features/fields/index.ts';
import { titleOf } from '@/shared/words/format.ts';
import { useOpenEntry } from '@/shared/data/open.ts';
import { cardFields } from '@/shared/words/table.ts';
import * as m from '@/paraglide/messages.js';

/** Cards with a picture (mockup `VK.gallery`): a file put there, else what a link shows (spec 087). */
export function GalleryView({
  types,
  entries,
  tables,
  names,
}: Readonly<{
  types: Type[];
  entries: Entry[];
  tables: Record<string, TableSettings>;
  names: Names;
}>) {
  const open = useOpenEntry();
  const cover = useCover();
  const count = (type: Type, entry: Entry) =>
    type.fields
      .filter((f) => f.kind === 'file' && Array.isArray(entry.values[f.key]))
      .reduce((n, f) => n + (entry.values[f.key] as unknown[]).length, 0);
  return (
    <div className="pb">
      <div className="gal">
        {entries.map((entry) => {
          const type = types.find((t) => t.id === entry.typeId);
          if (!type) return null;
          const settings = tables[type.id];
          const files = count(type, entry);
          const said = [
            types.length > 1 || !settings?.columns ? type.name : '',
            files && !settings?.columns ? m.value_files({ count: files }) : '',
          ].filter(Boolean);
          return (
            <button
              className="gcard"
              type="button"
              key={entry.id}
              data-entry={entry.id}
              onClick={() => open(entry.id)}
            >
              {coverFields(type.fields, settings?.cover).length ? (
                <Cover picture={cover(type.fields, entry, settings?.cover)} />
              ) : null}
              <b>{titleOf(entry)}</b>
              {said.length ? <small>{said.join(' · ')}</small> : null}
              <CardFields
                fields={cardFields('gallery', type, settings)}
                entry={entry}
                names={names}
              />
            </button>
          );
        })}
      </div>
      <p className="kfoot">{m.entries_count({ count: entries.length })}</p>
    </div>
  );
}
