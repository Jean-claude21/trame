import { z } from 'zod';

/** A detail's value, as Trame keeps it: a date is `2027-01-12`, `2027-01-12T09:00`, or two around a `/`. */
export type Value = string | number | boolean | string[] | null;
export type Values = Record<string, Value>;

/** One detail of a tool's items, and the field of a list that can hold it. */
export interface Detail {
  key: string;
  label: string;
  kind: 'text' | 'date' | 'number' | 'money' | 'choice' | 'checkbox';
  /** What the field needs beside its kind: options, hours, a long text, a web address. */
  settings?: Record<string, unknown>;
  /** Never written there: computed, or the tool's own. */
  reads?: true;
  /** Not said by the tool: proposed from the item's name, among the field's own options. */
  guessed?: true;
}
/** A place of a tool: one task list, one database, one folder. */
export interface Place {
  id: string;
  name: string;
  /** What it holds now, when a place has a figure of its own. */
  figure?: { value: number; unit: string } | undefined;
  /** Halves of it that can be followed alone, each with its own id. */
  parts?: { id: string; name: string }[] | undefined;
}
/** The person behind a read, as their browser says it; without it, nobody is there. */
export type Asker = Record<string, string>;
/** One original, as read there. */
export interface Item {
  id: string;
  /** What is left out was not read: it keeps its last version. */
  values: Values;
  link: string | null;
  gone: boolean;
  /** The entry it was written for, when the tool can keep that. */
  entry?: string | null;
  /** Known here only if it already is: it never makes an entry. */
  passing?: true;
  /** The same for all those alike: what the person says of one goes for the others. */
  like?: string;
  /** What it is, among the translation's `sorts`. */
  sort?: string;
  /** Which way its figure goes, whatever its sign here. */
  side?: -1 | 1;
  /** What the person said of it and of those alike. */
  said?: Saying;
  /** Nobody could tell what it is from its name: it waits for the person's word. */
  unclear?: true;
}
/** One of the things an item can be; `side`: only for a figure below or above zero. */
export interface Sort {
  id: string;
  name: string;
  side?: -1 | 1;
}
export interface Saying {
  name: string | null;
  sort: string | null;
}

export interface Reading {
  place: string;
  cursor: string | null;
  details: Detail[];
  timeZone: string;
  now: number;
  /** What is already followed there, as it was last read. */
  known: Map<string, Values>;
  /** Nothing older than this day is asked for. */
  since?: string | null;
  /** True for a look: what is not final yet may show. */
  look?: true;
  asker?: Asker | undefined;
  /** What the person said of items alike, by `like`. */
  said?: Map<string, Saying> | undefined;
}
export interface Writing {
  follow: string;
  place: string;
  /** Null for something the tool does not have yet. */
  item: string | null;
  entry: string;
  values: Values;
  /** Those to write: the others are as they were. */
  changed: string[];
  details: Detail[];
  timeZone: string;
  url: string;
}

/**
 * A tool as the engine needs it; an adapter speaks its language. Failures carry a `status` when the
 * tool gave one.
 */
export interface Translation {
  places(access: string, asker?: Asker, locale?: 'fr' | 'en'): Promise<Place[]>;
  details(access: string, place: string, locale: 'fr' | 'en'): Promise<Detail[]>;
  /** What changed since `cursor`. `whole`: every item there is; those left out are gone. */
  changes(
    access: string,
    ask: Reading,
  ): Promise<{ items: Item[]; cursor: string | null; whole: boolean }>;
  /** What its items can be: the person may say it of one, and of those alike. */
  sorts?(locale: 'fr' | 'en'): Sort[];
  /** Without it, nothing is ever sent back there. */
  write?(access: string, item: Writing): Promise<Item>;
  /** Only where Trame may take back what it wrote itself; without it nothing is ever deleted there. */
  remove?(access: string, place: string, item: string): Promise<void>;
  /** Whether these values have a place there at all: an event needs a date. */
  holds?(values: Values, known: boolean, now: number): boolean;
  /** An entry already here may be the same thing: how it is known, and what the tool decides then. */
  meets?: Meets;
  /** Gone there, an entry born here stays and loses these details only. */
  clears?: string[];
  watch?(
    access: string,
    door: { channel: string; token: string; address: string },
  ): Promise<{ resource: string; expiresAt: number }>;
  unwatch?(access: string, door: { channel: string; resource: string }): Promise<void>;
  /** The token of a knock, or null when it says nothing changed. */
  hookToken?(headers: Headers): string | null;
}

/** How two proofs are one thing: the same figure, days close enough, and names that agree. */
export interface Meets {
  same: string;
  near: { key: string; days: number };
  like: string;
  /** The tool has the last word on these; the person on the rest. */
  decides: string[];
}

/** Something a person may open in a tool: one bank among many. */
export interface Choice {
  id: string;
  name: string;
}
export interface Opened {
  id: string;
  name: string;
  /** The day the agreement ends. */
  until: string;
}
/** A tool opened on its own page: the person picks, agrees there, and comes back. */
export interface SignIn {
  /** Where it sends the person back, as registered there. */
  back: string;
  regions(): Promise<string[]>;
  choices(region: string): Promise<Choice[]>;
  /** The address of its page. */
  begin(ask: { choice: string; state: string; back: string; locale: string }): Promise<string>;
  /** The access kept from now on, with what it already opened. */
  finish(code: string, access: string | null): Promise<string>;
  opened(access: string): Opened[];
  /** Closes one there; null when nothing is left open. */
  close(access: string, id: string): Promise<string | null>;
}

/** A tool that can be followed, and how a person's access to it is found. */
export interface Followed {
  id: string;
  name: string;
  /** When its name is a word, not a brand. */
  english?: string;
  translation: Translation;
  /** A living access; refuses with `follow_closed` when the person must connect it first. */
  access(accountId: string): Promise<string>;
  /** Opened on its own page. */
  signIn?: SignIn;
  /** Read only a few times a day while the person is away: the tool allows no more. */
  rests?: true;
  /** What it holds has no address one could open. */
  linkless?: true;
  /** What it brings has a day: the person says from when. */
  dated?: true;
  /** Opened with a key the person makes there, at this address. */
  keyAt?: string;
  /** Kept out of the list of tools to follow: it has its own screen. */
  own?: true;
}

export const WAYS = ['reference', 'copy', 'follow'] as const;
export type Way = (typeof WAYS)[number];

const Key = z.string().min(1).max(100);
export const FollowInput = z.object({
  space: z.uuid(),
  tool: Key,
  place: z.string().min(1).max(300),
  /** Always said: what Trame does with it is the person's choice, never a habit of ours. */
  way: z.enum(WAYS),
  sends: z.boolean().default(false),
  /** The list that receives it; a new one without. */
  type: z.uuid().optional(),
  /** Each detail there, with the key of the field here; guessed by name and kind when left out. */
  fields: z.record(Key, Key).optional(),
  /** The new list's name; the place's without. */
  name: z.string().trim().min(1).max(60).optional(),
  timeZone: z.string().min(1).max(64).default('UTC'),
  since: z.iso.date().optional(),
});
export const FitInput = z.object({
  space: z.uuid(),
  place: z.string().min(1).max(300),
  type: z.uuid(),
});
/** One of the entries it may be, or « new »: another thing. */
export const SameInput = z.object({
  item: z.string().min(1).max(300),
  answer: z.union([z.uuid(), z.literal('new')]),
});
/** What the person says of an item and of those alike; nothing said takes it back. */
export const SayInput = z.object({
  like: z.string().min(1).max(100),
  name: z.string().trim().max(200).nullish(),
  sort: Key.nullish(),
});
export const SettleInput = z.object({
  entry: z.uuid(),
  detail: Key,
  keep: z.enum(['here', 'there']),
});
export const StopInput = z.object({ copies: z.enum(['keep', 'trash']).default('keep') });

/** What the reference way keeps, beside the link. */
export const REFERENCE = (details: Detail[]): Detail[] => {
  const date = details.find((d) => d.kind === 'date');
  return details.filter((d) => d.key === 'title' || d.key === 'link' || d === date);
};

const plain = (v: Value | undefined): string => {
  if (v === undefined || v === null || v === '' || v === false) return '';
  if (Array.isArray(v)) return v.length ? JSON.stringify([...v].sort()) : '';
  return typeof v === 'string' ? v.trim().replaceAll('\r\n', '\n') : JSON.stringify(v);
};
/** Nothing, an empty text and an unticked box say the same thing. */
export const same = (a: Value | undefined, b: Value | undefined) => plain(a) === plain(b);

/** A date in what a field can hold; a whole day is midnight where hours are kept. */
export function fitDate(
  value: Value,
  field: { time?: boolean | undefined; end?: boolean | undefined },
): Value {
  if (typeof value !== 'string' || !value) return null;
  const fit = (v: string) =>
    field.time ? (v.length === 10 ? `${v}T00:00` : v.slice(0, 16)) : v.slice(0, 10);
  const [start = '', end = ''] = value.split('/');
  return field.end && end && fit(end) > fit(start) ? `${fit(start)}/${fit(end)}` : fit(start);
}

export interface Agreed {
  here: Values;
  there: Values;
}
/**
 * Detail by detail: the side that changed since both agreed speaks. Changed on both, and differently,
 * it is the person's to choose: nothing moves until then.
 */
export function merge(
  agreed: Agreed,
  here: Values,
  there: Values,
  keys: string[],
): { toHere: string[]; toThere: string[]; clashes: string[]; settled: string[] } {
  const out = { toHere: [], toThere: [], clashes: [], settled: [] } as Record<string, string[]>;
  for (const key of keys) {
    const moved = !same(here[key], agreed.here[key]);
    const movedThere = key in there && !same(there[key], agreed.there[key]);
    if (moved && movedThere) out[same(here[key], there[key]) ? 'settled' : 'clashes']!.push(key);
    else if (moved) out.toThere!.push(key);
    else if (movedThere) out.toHere!.push(key);
  }
  return out as ReturnType<typeof merge>;
}

/** A field's key made from the tool's word, unlike those already taken. */
export function keyFor(label: string, taken: Set<string>): string {
  const word =
    label
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .toLowerCase()
      .replace(/^[^a-z]+|_+$/g, '')
      .slice(0, 34) || 'detail';
  let key = word;
  for (let n = 2; taken.has(key); n++) key = `${word}_${n}`;
  taken.add(key);
  return key;
}
