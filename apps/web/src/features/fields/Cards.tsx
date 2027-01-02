import { Icon } from '@trame/design';
import { coverFields, type Names } from '@trame/contracts';
import { fileUrl } from '@/shared/data/api.ts';
import { isImage, type Entry, type Field } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { LinkPicture } from './previews.tsx';
import { filesOf } from '@/shared/words/files.ts';
import { isNamed, linkText } from '@/shared/words/table.ts';
import { ValueView } from './ValueView.tsx';

/** Whether a field says something of this entry: a box always does. */
const says = (field: Field, entry: Entry) =>
  field.kind === 'checkbox' || entry.values[field.key] !== undefined;

/** These speak for themselves: a coloured option, a site, a file. The others need their name. */
const plain = (field: Field) =>
  field.kind === 'choice' ||
  field.kind === 'file' ||
  (field.kind === 'text' && Boolean(field.format) && field.format !== 'plain');

/** The fields chosen for a card (spec 087), each as its settings say; an empty one takes no room. */
export function CardFields({
  fields,
  entry,
  names = {},
  bare = false,
}: Readonly<{ fields: Field[]; entry: Entry; names?: Names; bare?: boolean }>) {
  const said = fields.filter((f) => says(f, entry));
  if (!said.length) return null;
  return (
    <span className="cf">
      {said.map((f) => (
        <span key={f.key} className="cf-v" title={f.label}>
          {bare || plain(f) ? null : <small>{f.label}</small>}
          {isNamed(f) ? (
            <span>{linkText(f, entry.values[f.key], names)}</span>
          ) : (
            <ValueView field={f} value={entry.values[f.key]} flat />
          )}
        </span>
      ))}
    </span>
  );
}

/** What gives a card its picture: an image put there, else the page of a link. */
export interface Picture {
  src?: string;
  address?: string;
}

/** The picture of a card, among the fields that may give one: files come before links. */
export function useCover() {
  const { space, files } = useConsole();
  return (fields: Field[], entry: Entry, chosen?: string | null): Picture | null => {
    for (const field of coverFields(fields, chosen)) {
      const value = entry.values[field.key];
      if (field.kind !== 'file') {
        if (typeof value === 'string') return { address: value };
        continue;
      }
      const image = filesOf(value, files).find((f) => isImage(f.mime) && !f.missingSince);
      if (image) return { src: fileUrl(space, image) };
    }
    return null;
  };
}

export function Cover({ picture }: Readonly<{ picture: Picture | null }>) {
  return (
    <span className="gpv">
      {picture?.src ? (
        <img src={picture.src} alt="" loading="lazy" />
      ) : picture?.address ? (
        <LinkPicture address={picture.address} />
      ) : (
        <Icon name="i-file" />
      )}
    </span>
  );
}
