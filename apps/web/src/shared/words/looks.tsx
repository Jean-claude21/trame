import type { CSSProperties } from 'react';
import {
  hueFor,
  listHue,
  lookOf,
  optionLooks,
  type Look,
  type Looks,
  type TopicIcon,
} from '@trame/contracts';
import { Icon, type IconName } from '@trame/design';
import type { App, Field, Structure, Type } from '@/shared/data/shapes.ts';

/** What a mark wears (spec 136): a picture or a letter, on a colour; without colour, a plain sign. */
export interface Worn {
  icon?: TopicIcon | undefined;
  letter?: string | undefined;
  hue?: number | undefined;
}

const NONE: Looks = {};
const firstLetter = (name: string) => [...name.trim()][0]?.toUpperCase() ?? '';

/** A topic: what was chosen for it, else what its name calls, else its first letter. */
export function wornByApp(app: App, looks: Looks = NONE): Worn {
  const { icon } = app;
  const found = icon === 'letter' ? undefined : (icon ?? lookOf(app.name, looks).icons[0]);
  return { icon: found, letter: firstLetter(app.name), hue: app.hue };
}

/** A list: its own picture, on a colour close to its topic's, unless someone chose another. */
export function wornByType(structure: Structure, type: Type): Worn {
  const look = lookOf(type.name, structure.looks, type.id);
  const app = type.appId ? structure.apps.find((a) => a.id === type.appId) : undefined;
  const beside = app
    ? listHue(
        app.hue,
        structure.types.filter((t) => t.appId === app.id).findIndex((t) => t.id === type.id),
      )
    : undefined;
  return {
    icon: look.icons[0],
    hue: (look.own ? look.hue : undefined) ?? beside ?? look.hue ?? undefined,
  };
}

/** What a name will wear, while it is being written. */
export function wornByName(name: string, structure: Structure): Worn {
  if (!name.trim()) return {};
  const icon = lookOf(name, structure.looks).icons[0];
  return {
    icon,
    letter: firstLetter(name),
    hue: hueFor(
      name,
      structure.apps.map((a) => a.hue),
    ),
  };
}

/** The pictures of a choice that sorts things; null for a choice that says how far they got. */
export const wornByOptions = (field: Field, looks?: Looks): Record<string, Look> | null =>
  field.kind === 'choice' ? optionLooks(field, looks) : null;

export function Mark({
  worn,
  plain = 'i-inbox',
  size = '',
}: Readonly<{ worn: Worn; plain?: IconName; size?: '' | 'big' | 'small' }>) {
  const { icon, letter, hue } = worn;
  return (
    <span
      className={`hmark${size ? ` ${size}` : ''}${hue === undefined ? '' : ' tinted'}`}
      style={hue === undefined ? undefined : ({ '--hue': hue } as CSSProperties)}
      aria-hidden="true"
    >
      {icon ? (
        <Icon name={`t-${icon}`} />
      ) : hue !== undefined && letter ? (
        letter
      ) : (
        <Icon name={plain} />
      )}
    </span>
  );
}
