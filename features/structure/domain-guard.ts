import { Field, TITLE_KEY, normalize } from './domain.ts';

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length]!;
}

export interface KnownType {
  id: string;
  name: string;
  aliases: string[];
  fields: Pick<Field, 'key' | 'kind' | 'label'>[];
}

export type GuardResult =
  | { verdict: 'free' }
  | { verdict: 'taken'; type: KnownType; name: string }
  | { verdict: 'close'; type: KnownType; reason: 'name' | 'fields'; detail: string };

/** The fields' signature, title aside: what the entries of a type hold. */
function signature(fields: KnownType['fields']): Set<string> {
  return new Set(
    fields.filter((f) => f.key !== TITLE_KEY).map((f) => `${normalize(f.label)}:${f.kind}`),
  );
}

/**
 * The guard of types (schemas, section 14): never two names for the same thing. It compares names
 * and other names, then fields. It never guesses meaning: that is the AI's work, from the names
 * the map gives it. `except` leaves out the type being edited.
 */
export function guardType(
  candidate: { name: string; aliases?: string[]; fields: KnownType['fields'] },
  known: KnownType[],
  except?: string,
): GuardResult {
  const others = known.filter((t) => t.id !== except);
  const asked = [candidate.name, ...(candidate.aliases ?? [])];
  for (const type of others) {
    const names = [type.name, ...type.aliases].map(normalize);
    const hit = asked.find((name) => names.includes(normalize(name)));
    if (hit) return { verdict: 'taken', type, name: hit };
  }
  for (const type of others) {
    for (const name of [type.name, ...type.aliases]) {
      const a = normalize(candidate.name);
      const b = normalize(name);
      const gap = distance(a, b);
      if (Math.min(a.length, b.length) >= 4 && gap <= (Math.min(a.length, b.length) >= 8 ? 2 : 1)) {
        return { verdict: 'close', type, reason: 'name', detail: name };
      }
    }
  }
  const mine = signature(candidate.fields);
  if (mine.size >= 2) {
    for (const type of others) {
      const theirs = signature(type.fields);
      const shared = [...mine].filter((s) => theirs.has(s)).length;
      const union = new Set([...mine, ...theirs]).size;
      if (shared >= 2 && shared / union >= 0.75) {
        return { verdict: 'close', type, reason: 'fields', detail: `${shared}/${union}` };
      }
    }
  }
  return { verdict: 'free' };
}
