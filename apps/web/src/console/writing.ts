import type { ChangeSpec, EditorState, TransactionSpec } from '@codemirror/state';

/**
 * The gestures of the text editor (spec 036), shared by its bar, its shortcuts and « / ». Each one
 * says how the text changes; done again, it undoes itself.
 */
export type Gesture = (state: EditorState) => TransactionSpec;

/** Puts a sign around what is selected, or takes it off. */
export const around =
  (sign: string): Gesture =>
  (state) => {
    const { from, to } = state.selection.main;
    const n = sign.length;
    const text = state.sliceDoc(from, to);
    if (state.sliceDoc(from - n, from) === sign && state.sliceDoc(to, to + n) === sign)
      return {
        changes: [
          { from: from - n, to: from },
          { from: to, to: to + n },
        ],
        selection: { anchor: from - n, head: to - n },
      };
    return {
      changes: { from, to, insert: `${sign}${text}${sign}` },
      selection: { anchor: from + n, head: to + n },
    };
  };

/** The sign a line starts with: a title, a list, a box, a quote. */
const START = /^(\s*)(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+|>\s?)?/;

/** Starts the selected lines with a sign, in place of the one they have; or takes it off. */
export const start =
  (sign: string): Gesture =>
  (state) => {
    const { from, to } = state.selection.main;
    const first = state.doc.lineAt(from).number;
    const last = state.doc.lineAt(to).number;
    const lines = Array.from({ length: last - first + 1 }, (_, i) => state.doc.line(first + i));
    const signOf = (i: number) => (/^\d/.test(sign) ? `${i + 1}. ` : sign);
    const has = lines.map((l) => START.exec(l.text)!);
    const same = has.every((h, i) => h[2] === signOf(i));
    const changes: ChangeSpec[] = lines.map((l, i) => {
      const at = l.from + has[i]![1]!.length;
      return { from: at, to: at + (has[i]![2]?.length ?? 0), insert: same ? '' : signOf(i) };
    });
    const set = state.changes(changes);
    // The caret stays after the sign, where the person writes.
    return {
      changes: set,
      selection: {
        anchor: set.mapPos(state.selection.main.anchor, 1),
        head: set.mapPos(state.selection.main.head, 1),
      },
    };
  };

/** Puts a block on its own lines, then selects the part to fill in (places in the block). */
export const block =
  (text: string, first: number, to = first): Gesture =>
  (state) => {
    const line = state.doc.lineAt(state.selection.main.to);
    const alone = !line.text.trim();
    const before = alone ? '' : '\n\n';
    const from = alone ? line.from : line.to;
    const at = from + before.length;
    // A blank line below: a table would take the next line as a row.
    const last = line.number === state.doc.lines;
    const after = last || state.doc.line(line.number + 1).text.trim() ? '\n' : '';
    return {
      changes: { from, to: line.to, insert: before + text + after },
      selection: { anchor: at + first, head: at + to },
    };
  };

/** Pastes a text; one of several lines is set apart from what is around it. */
export const paste =
  (text: string): Gesture =>
  (state) => {
    const { from, to } = state.selection.main;
    const blocks = text.includes('\n') || /^(#{1,6} |> |[-*+] |\d+\. )/.test(text);
    const before = blocks && state.sliceDoc(state.doc.lineAt(from).from, from).trim() ? '\n\n' : '';
    const after = blocks && state.sliceDoc(to, state.doc.lineAt(to).to).trim() ? '\n\n' : '';
    return {
      changes: { from, to, insert: before + text + after },
      selection: { anchor: from + before.length + text.length },
    };
  };

/** Makes a link of what is selected; the address is then to write. */
export const link: Gesture = (state) => {
  const { from, to } = state.selection.main;
  const text = state.sliceDoc(from, to);
  const isUrl = /^https?:\/\/\S+$/.test(text);
  const insert = isUrl ? `[](${text})` : `[${text}](https://)`;
  // Without a text, the caret goes where the text is written.
  const anchor = isUrl || !text ? from + 1 : from + insert.length - 1;
  return { changes: { from, to, insert }, selection: { anchor } };
};

/** A link to an entry, as it is kept in the text. */
export const entryLink = (id: string, title: string) =>
  `[${title.replace(/[[\]\n]/g, ' ').trim()}](trame:${id})`;

/** Ticks or clears the box on one line of a text (counted from 0). Any other line is left as is. */
export function tickLine(text: string, line: number): string {
  const lines = text.split('\n');
  lines[line] = lines[line]!.replace(
    /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/,
    (_, a: string, on: string, b: string) => `${a}${on === ' ' ? 'x' : ' '}${b}`,
  );
  return lines.join('\n');
}
