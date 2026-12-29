import type { Entry } from '@trame/entries';
import type { Routine } from '@trame/routines';
import type { Structure, Type } from '@trame/structure';

/**
 * What an assistant must know right after it wrote (spec 069), told by the tool itself: an assistant
 * that never read the instructions acts the same.
 */

const day = (value: unknown) => (typeof value === 'string' ? value.slice(0, 10) : '');

/** The routines that already watch this date of this entry. */
const watched = (routines: Routine[], entry: Entry, key: string) =>
  routines.some(({ paused, when }) => {
    if (paused) return false;
    if (when.kind === 'deadline') return when.type === entry.typeId && when.field === key;
    return (
      when.kind === 'moments' &&
      (when.entry === entry.id || when.type === entry.typeId) &&
      (!when.field || when.field === key)
    );
  });

/** The dates to come nothing reminds of, by collection and field. */
export function silentDates(
  structure: Structure,
  routines: Routine[],
  entries: Entry[],
  today: string,
): { type: Type; key: string; label: string; entries: Entry[] }[] {
  const out = new Map<string, { type: Type; key: string; label: string; entries: Entry[] }>();
  for (const entry of entries) {
    const type = structure.types.find((t) => t.id === entry.typeId);
    for (const f of type?.fields ?? []) {
      if (f.kind !== 'date' || day(entry.values[f.key]) <= today) continue;
      if (watched(routines, entry, f.key)) continue;
      const at = `${type!.id}.${f.key}`;
      const known = out.get(at) ?? { type: type!, key: f.key, label: f.label, entries: [] };
      out.set(at, { ...known, entries: [...known.entries, entry] });
    }
  }
  return [...out.values()];
}

/** Links left empty that a total somewhere counts on: without them it is false, silently. */
export function missingLinks(
  structure: Structure,
  entry: Entry,
): { target: Type; labels: string[]; feeds: string[] }[] {
  const type = structure.types.find((t) => t.id === entry.typeId);
  const out = new Map<string, { target: Type; labels: string[]; feeds: string[]; held: boolean }>();
  for (const f of type?.fields ?? []) {
    if (f.kind !== 'link') continue;
    const target = structure.types.find((t) => t.id === f.target);
    const feeds = (target?.fields ?? []).filter(
      (x) => x.kind === 'rollup' && x.from.type === type!.id && x.from.link === f.key,
    );
    if (!target || !feeds.length) continue;
    const value = entry.values[f.key];
    const full = Array.isArray(value) ? value.length > 0 : Boolean(value);
    const known = out.get(target.id) ?? { target, labels: [], feeds: [], held: false };
    // Two links to the same place (from, to): one of them is enough.
    out.set(target.id, {
      target,
      labels: [...known.labels, f.label],
      feeds: [...known.feeds, ...feeds.map((x) => x.label)],
      held: known.held || full,
    });
  }
  return [...out.values()].filter((m) => !m.held);
}
