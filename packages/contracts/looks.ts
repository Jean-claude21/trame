import type { TopicIcon } from './topics.ts';
import { TOPIC_ICONS, nextHue } from './topics.ts';
import { doneOption, type TableField } from './table.ts';
import PICTURES from './pictures.json' with { type: 'json' };

/**
 * The picture and the colour a thing wears by itself (spec 136): a topic, a list, one of its options.
 * The words are data (`pictures.json`, French and English); a name they do not know is asked once
 * from the AI and kept by the space; what a person chose always wins.
 */
export interface Look {
  /** The best first; empty: nothing says it. */
  icons: TopicIcon[];
  hue: number | null;
  /** Chosen by a person: never written over. */
  own?: boolean | undefined;
}
/** What a space knows beyond the words: by folded name, or by the id of a list. */
export type Looks = Record<string, Look>;

interface Picture {
  hue: number;
  near: TopicIcon[];
  words: string[];
}
const DATA = PICTURES as Record<TopicIcon, Picture>;

/** A name as looks are kept: no accents, no case, words parted by one space. */
export const lookKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/gi, 'oe')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 120);

const single = (word: string) => (word.length > 3 ? word.replace(/[sx]$/, '') : word);
const singles = (key: string) => key.split(' ').map(single).join(' ');
const BY_WORD = new Map(
  TOPIC_ICONS.flatMap((icon) => DATA[icon].words.map((w) => [singles(w), icon] as const)),
);
const LONGEST = Math.max(...[...BY_WORD.keys()].map((w) => w.split(' ').length));

/** The pictures a name calls by its words: the longest group of words first, then in their order. */
export function picturesOf(name: string): TopicIcon[] {
  const words = singles(lookKey(name)).split(' ');
  const found: TopicIcon[] = [];
  const taken = new Set<number>();
  for (let size = Math.min(LONGEST, words.length); size > 0; size--)
    for (let at = 0; at + size <= words.length; at++) {
      const span = Array.from({ length: size }, (_, i) => at + i);
      const icon = BY_WORD.get(words.slice(at, at + size).join(' '));
      if (!icon || span.some((i) => taken.has(i))) continue;
      span.forEach((i) => taken.add(i));
      found.push(icon);
    }
  // « List » says nothing of what it holds: any other word comes before.
  return [...new Set(found)].sort((a, b) => Number(a === 'list') - Number(b === 'list'));
}

export const hueOfPicture = (icon: TopicIcon) => DATA[icon].hue;

/** How a name looks, by the person's choice, then its words, then what the AI said. */
export function lookOf(name: string, looks: Looks = {}, id?: string): Look {
  const own = (id ? looks[id] : undefined) ?? looks[lookKey(name)];
  if (own?.own) return own;
  const icons = picturesOf(name);
  if (icons[0]) return { icons, hue: hueOfPicture(icons[0]) };
  return own ?? { icons: [], hue: null };
}

/** What a mark wears: a picture or a letter, on a colour; without colour, a plain sign. */
export interface Worn {
  icon?: TopicIcon | undefined;
  letter?: string | undefined;
  hue?: number | undefined;
}
export const firstLetter = (name: string) => [...name.trim()][0]?.toUpperCase() ?? '';

/** Words that name nothing by themselves are skipped while another stays: « Salle des Tilleuls », ST. */
export function initialsOf(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const proper = words.filter((w) => !/^\p{Ll}/u.test(w));
  return (proper.length ? proper : words).slice(0, 2).map(firstLetter).join('');
}
/** Whether a list names people or businesses: its picture says so, or how to reach them (spec 142). */
export const namesSomeone = (
  list: { id: string; name: string; fields: { kind: string; format?: string | undefined }[] },
  looks: Looks = {},
): boolean =>
  lookOf(list.name, looks, list.id).icons[0] === 'people' ||
  list.fields.some((f) => f.kind === 'text' && (f.format === 'email' || f.format === 'phone'));

interface Topic {
  name: string;
  icon: string | null;
  hue: number;
}
/** A topic: what was chosen for it, else what its name calls, else its first letter. */
export function wornByTopic({ name, icon, hue }: Topic, looks: Looks = {}): Worn {
  const found =
    icon === 'letter' ? undefined : ((icon as TopicIcon) ?? lookOf(name, looks).icons[0]);
  return { icon: found, letter: firstLetter(name), hue };
}
/** An entry wears its topic's; in no topic, its list's. */
export function wornByEntry(
  list: { id: string; name: string },
  topic: Topic | null,
  looks: Looks = {},
): Worn {
  if (topic) return wornByTopic(topic, looks);
  const look = lookOf(list.name, looks, list.id);
  return { icon: look.icons[0], hue: look.hue ?? undefined };
}
/** What its title calls, in the colour of the topic that has that picture; nothing when it calls none. */
export function wornByTitle(title: string, topics: Worn[]): Worn {
  const icons = picturesOf(title);
  const topic = topics.find((t) => t.icon && icons.includes(t.icon));
  const icon = topic?.icon ?? icons[0];
  return icon ? { icon, hue: topic?.hue ?? hueOfPicture(icon) } : {};
}

/** Three pictures to offer first: what the name calls, then what is close to it. */
export function offered(name: string, looks: Looks = {}): TopicIcon[] {
  const first = [...new Set([...picturesOf(name), ...(looks[lookKey(name)]?.icons ?? [])])];
  const near = first[0] ? DATA[first[0]].near : (['star', 'list', 'box'] as const);
  return [...new Set([...first, ...near])].slice(0, 3);
}

/** The colour of a new topic: the one of its picture while no other wears it, else the next one. */
export function hueFor(name: string, used: readonly number[], icon?: string | null): number {
  const picture = (TOPIC_ICONS as readonly string[]).includes(icon ?? '')
    ? (icon as TopicIcon)
    : picturesOf(name)[0];
  const hue = picture && hueOfPicture(picture);
  return hue !== undefined && !used.includes(hue) ? hue : nextHue(used);
}

type OptionField = Pick<TableField, 'kind' | 'options'> & { done?: string | null | undefined };
/** Whether a choice sorts things by what they are, and not by how far they got. */
export const sortsThings = (field: OptionField) =>
  field.kind === 'choice' && (field.options?.length ?? 0) > 1 && !doneOption(field as never);

/** The looks of a choice's options: shown when at least half have a picture, or none. */
export function optionLooks(field: OptionField, looks: Looks = {}): Record<string, Look> | null {
  if (!sortsThings(field)) return null;
  const all = field.options!.map((o) => [o, lookOf(o, looks)] as const);
  return all.filter(([, l]) => l.icons.length).length * 2 >= all.length
    ? Object.fromEntries(all)
    : null;
}

interface Named {
  apps: { name: string; icon: string | null }[];
  types: { id: string; name: string; fields: OptionField[] }[];
}
/** The most names asked from the AI at once. */
export const MAX_ASKED = 60;
/** A name to draw, with the others of its choice: « habits » beside « food » are clothes. */
export interface Unknown {
  name: string;
  among?: string[] | undefined;
}
/** The names nothing says how to draw yet: neither the words, nor the AI, nor a person. */
export function unknownNames(space: Named, looks: Looks = {}): Unknown[] {
  const names: Unknown[] = [
    ...space.apps.filter((a) => !a.icon).map((a) => ({ name: a.name })),
    ...space.types.filter((t) => !looks[t.id]).map((t) => ({ name: t.name })),
    ...space.types.flatMap((t) =>
      t.fields.filter(sortsThings).flatMap((f) => {
        const options = f.options ?? [];
        return options.map((name) => ({
          name,
          among: options.filter((o) => o !== name).slice(0, 8),
        }));
      }),
    ),
  ];
  const asked = new Map(names.map((n) => [lookKey(n.name), n]));
  return [...asked]
    .filter(([key, { name }]) => key && !looks[key] && !picturesOf(name).length)
    .map(([, unknown]) => unknown)
    .slice(0, MAX_ASKED);
}

/** The looks that only these lists and their options need: what a shared part may tell. */
export function looksOfTypes(types: Named['types'], looks: Looks): Looks {
  const keys = types.flatMap((t) => [
    t.id,
    lookKey(t.name),
    ...t.fields.flatMap((f) => (f.options ?? []).map(lookKey)),
  ]);
  return Object.fromEntries(keys.flatMap((k) => (looks[k] ? [[k, looks[k]]] : [])));
}
