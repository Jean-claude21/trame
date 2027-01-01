import type { Detail, Item, Place, Translation, Values } from './domain.ts';

interface Kept {
  place: string;
  values: Values;
  gone: boolean;
  seq: number;
}
export interface LocalTool extends Translation {
  write: NonNullable<Translation['write']>;
  store: Map<string, Kept>;
  /** What was written there by Trame, in order. */
  written: { item: string; changed: string[] }[];
  /** Plays the person in their own tool. */
  touch: (id: string, values: Values, more?: { place?: string; gone?: boolean }) => void;
}

/** A tool standing in for the person's own, in development and in the tests. */
export function localTool(
  places: Place[] = [
    { id: 'home', name: 'Maison' },
    { id: 'work', name: 'Travail' },
  ],
): LocalTool {
  const store = new Map<string, Kept>();
  const written: LocalTool['written'] = [];
  let seq = 0;
  const shown = (id: string, k: Kept): Item => ({
    id,
    values: k.values,
    link: `https://tool.local/${id}`,
    gone: k.gone,
  });
  const touch: LocalTool['touch'] = (id, values, more) => {
    const was = store.get(id) ?? { place: 'home', values: {}, gone: false, seq: 0 };
    store.set(id, { ...was, ...more, values: { ...was.values, ...values }, seq: ++seq });
  };
  const DETAILS: Record<'fr' | 'en', Detail[]> = {
    fr: details('Titre', 'Échéance', 'Notes', 'Fait'),
    en: details('Title', 'Due', 'Notes', 'Done'),
  };
  return {
    store,
    written,
    touch,
    places: async () => places,
    details: async (_access, _place, locale) => DETAILS[locale],
    changes: async (_access, ask) => ({
      items: [...store]
        .filter(([, k]) => k.place === ask.place && k.seq > Number(ask.cursor ?? 0))
        .map(([id, k]) => shown(id, k)),
      cursor: String(seq),
      whole: false,
    }),
    write: async (_access, item) => {
      const id = item.item ?? `made-${seq + 1}`;
      touch(id, Object.fromEntries(item.changed.map((k) => [k, item.values[k] ?? null])), {
        place: item.place,
      });
      written.push({ item: id, changed: item.changed });
      return shown(id, store.get(id)!);
    },
  };
}

function details(title: string, due: string, notes: string, done: string): Detail[] {
  return [
    { key: 'title', label: title, kind: 'text' },
    { key: 'due', label: due, kind: 'date', settings: { deadline: true } },
    { key: 'notes', label: notes, kind: 'text', settings: { long: true } },
    { key: 'done', label: done, kind: 'checkbox' },
  ];
}
