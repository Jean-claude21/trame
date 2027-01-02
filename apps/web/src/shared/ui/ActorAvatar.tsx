import { assistantLogo, BRANDS, Icon } from '@trame/design';
import type { Change } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Face, memberPhoto, myPhoto } from './Face.tsx';

/**
 * Who made a Change, as a face: the assistant's real logo (Claude, ChatGPT), the messenger's logo,
 * a code mark for a program, else the person's photo or initial.
 */
export function ActorAvatar({ change }: Readonly<{ change: Change }>) {
  const { viewer, space, structure } = useConsole();
  const icon =
    change.via === 'chat' && change.access
      ? assistantLogo(change.access)
      : change.via === 'messenger'
        ? BRANDS.messenger!.icon
        : change.via === 'calendar'
          ? BRANDS.calendar!.icon
          : change.via === 'api' && change.access
            ? 'i-code'
            : null;
  if (icon)
    return (
      <span className="av">
        <Icon name={icon} />
      </span>
    );
  // Signed with the name of then, or the e-mail: one's own photo, else the member of that name.
  const mine = change.actor === viewer.email || change.actor === viewer.name;
  const person = mine ? undefined : structure.people.find((p) => p.name === change.actor);
  const src = mine ? myPhoto(viewer.photo) : person ? memberPhoto(space.id, person) : null;
  return <Face className="av" name={change.access ?? change.actor} src={src} />;
}
