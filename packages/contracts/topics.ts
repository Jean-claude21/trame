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

/** The pictures a topic can wear (spec 120), named by what they show. */
export const TOPIC_ICONS = [
  'heart',
  'plane',
  'wallet',
  'briefcase',
  'pulse',
  'paper',
  'home',
  'food',
  'cart',
  'train',
  'leaf',
  'book',
  'weights',
  'car',
  'paw',
  'music',
  'camera',
  'cap',
  'key',
  'gift',
  'star',
  'tools',
  'people',
  'baby',
  'chart',
  'calendar',
  'globe',
  'pen',
  'sun',
  'code',
  'phone',
  'box',
  'shield',
  'bulb',
  'trophy',
  'palette',
  'shirt',
  'bed',
  'bike',
  'flower',
  'shop',
  'film',
  'game',
  'map',
  'cup',
  'list',
] as const;
export type TopicIcon = (typeof TOPIC_ICONS)[number];

/** What a topic may be told to wear: a picture, or its first letter; nothing: what its name calls (spec 136). */
export const TOPIC_MARKS = [...TOPIC_ICONS, 'letter'] as const;
export type TopicMark = (typeof TOPIC_MARKS)[number];

/** The colours topics take in turn: the least used one comes next. */
export const TOPIC_HUES = [85, 277, 155, 45, 350, 245, 200, 315] as const;
/** The colour of each list of a topic, from the topic's own: the same list keeps the same one. */
export const listHue = (topic: number | undefined, at: number): number => {
  const from = Math.max(0, TOPIC_HUES.indexOf(topic as (typeof TOPIC_HUES)[number]));
  return at === 0 && topic !== undefined ? topic : TOPIC_HUES[(from + at) % TOPIC_HUES.length]!;
};
export const nextHue = (used: readonly number[]): number => {
  const times = (hue: number) => used.filter((h) => h === hue).length;
  return [...TOPIC_HUES].sort((a, b) => times(a) - times(b))[0]!;
};
