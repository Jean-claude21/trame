import type { Structure } from '@trame/structure';
import { type Entry, nameOf as entryName, type Change } from '@trame/entries';
import { valueLine } from './domain.ts';

export interface ToolResult {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
  /** What the screen in the chat draws (spec 013); the text above stays complete without it. */
  structuredContent?: Record<string, unknown>;
}

export const withScreen = (result: ToolResult, data: Record<string, unknown>): ToolResult => ({
  ...result,
  structuredContent: data,
});

/** A short label for one operation, for the decision screen. */
export function opLabel(op: Record<string, unknown>): string {
  const pick = (v: unknown, keys: string[]) =>
    v && typeof v === 'object'
      ? keys.map((k) => (v as Record<string, unknown>)[k]).find((x) => typeof x === 'string')
      : undefined;
  const label =
    pick(op.values, ['title', 'text', 'name']) ??
    pick(op.app, ['name']) ??
    pick(op.type, ['name']) ??
    pick(op.view, ['name']) ??
    pick(op.skill, ['name']) ??
    pick(op.access, ['name']) ??
    pick((op.routine as Record<string, unknown> | undefined)?.what, ['text']) ??
    (typeof op.name === 'string' ? op.name : undefined);
  return typeof label === 'string' ? label.slice(0, 80) : '';
}

export const text = (lines: (string | false | null | undefined)[]): ToolResult => ({
  content: [{ type: 'text', text: lines.filter((l) => l !== false && l != null).join('\n') }],
});
export const fail = (message: string): ToolResult => ({ ...text([message]), isError: true });

/** Every value of an entry, a line each, so the assistant can work on them without another call. */
export const fullLines = (structure: Structure, type: Structure['types'][number], e: Entry) =>
  type.fields
    .filter((f) => e.values[f.key] != null)
    .map(
      (f) =>
        `  ${f.label} (${f.key}): ${valueLine(f, e.values[f.key], structure.people).slice(0, 2000)}`,
    );

/** A saved view's own address. */
export const viewLink = (base: string, space: string, v: Structure['views'][number]) =>
  `${base}/s/${space}/${v.appId ? `app/${v.appId}` : v.typeId ? `c/${v.typeId}` : 'all'}?v=${v.id}`;

/** A type by id or name (or one of its other names) in a structure. */
export function typeOf(structure: Structure, wanted: unknown) {
  if (typeof wanted !== 'string' || !wanted.trim()) return undefined;
  const w = wanted.trim().toLowerCase();
  return structure.types.find(
    (t) =>
      t.id === wanted || t.name.toLowerCase() === w || t.aliases.some((a) => a.toLowerCase() === w),
  );
}

export const where = (structure: Structure, entry: Entry) => {
  const type = structure.types.find((t) => t.id === entry.typeId);
  if (!type) return '';
  const app = structure.apps.find((a) => a.id === type.appId);
  return app ? `${app.name} · ${type.name}` : type.name;
};
/** The title, or the first words when the collection leaves it out. */
export const titleOf = (entry: Entry) => entryName(entry);

export function changeText(change: Change, base: string): string[] {
  const effects = change.effects.map((e) => `${e.kind}${'id' in e ? ` ${e.id}` : ''}`);
  return change.state === 'proposed'
    ? [
        `Proposed (change ${change.id}): nothing is done nor scheduled yet. Say that it waits for a yes, from a member who can edit, in the console:`,
        `${base}/`,
      ]
    : [
        `Applied (change ${change.id}), undoable from the history:`,
        ...effects.map((e) => `- ${e}`),
      ];
}

/** An operation as the assistant wrote it: « view.create “Tout” ». */
export const opName = (op: unknown): string => {
  const o = (op ?? {}) as Record<string, unknown>;
  const on = o[String(o.op).split('.')[0]!];
  const said = typeof on === 'object' && on !== null ? (on as { name?: unknown }).name : on;
  return typeof said === 'string' ? `${String(o.op)} “${said}”` : String(o.op);
};
