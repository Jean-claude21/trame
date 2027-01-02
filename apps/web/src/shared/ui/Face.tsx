import { useState } from 'react';
import { useConsole } from '@/shared/data/context.tsx';

const initial = (text: string) => (text.trim()[0] ?? '?').toUpperCase();

/** One person, as they show themselves: their photo, else the first letter of their name. */
export function Face({
  name,
  src,
  className = 'face',
}: Readonly<{ name: string; src: string | null; className?: string }>) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <span className={className} aria-hidden="true">
      {src && broken !== src ? (
        <img src={src} alt="" onError={() => setBroken(src)} />
      ) : (
        initial(name)
      )}
    </span>
  );
}

/** The address of one's own photo; it changes with the photo. */
export const myPhoto = (version: string | null) => (version ? `/v1/me/photo?v=${version}` : null);
/** The address of a member's photo, which opens for the members of that space only. */
export const memberPhoto = (space: string, person: { id: string; photo: string | null }) =>
  person.photo ? `/v1/spaces/${space}/people/${person.id}/photo?v=${person.photo}` : null;

/** A member of the space on screen, known by their account. */
export function MemberFace({ id, email }: Readonly<{ id: string; email: string }>) {
  const { space, structure } = useConsole();
  const person = structure.people.find((p) => p.id === id);
  return <Face name={person?.name ?? email} src={person ? memberPhoto(space.id, person) : null} />;
}

const SHOWN = 3;
/** Who is in a space, one over the other. */
export function Faces({
  space,
  people,
}: Readonly<{ space: string; people: { id: string; name: string; photo: string | null }[] }>) {
  const shown = people.length > SHOWN ? people.slice(0, SHOWN - 1) : people;
  return (
    <span className="faces" title={people.map((p) => p.name).join(', ')}>
      {shown.map((p) => (
        <Face key={p.id} name={p.name} src={memberPhoto(space, p)} />
      ))}
      {shown.length < people.length ? (
        <span className="face more">+{people.length - shown.length}</span>
      ) : null}
    </span>
  );
}
