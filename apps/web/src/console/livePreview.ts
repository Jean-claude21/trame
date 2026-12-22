import { syntaxTree } from '@codemirror/language';
import type { EditorState, Range } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';

/**
 * Markdown shown in its form while it is written (spec 036). The text itself never changes: signs
 * are only hidden, and come back on the line being written.
 */
class Bullet extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const dot = document.createElement('span');
    dot.className = 'cm-dot';
    dot.textContent = '•';
    return dot;
  }
}

class Tick extends WidgetType {
  constructor(readonly on: boolean) {
    super();
  }
  override eq(other: Tick) {
    return other.on === this.on;
  }
  toDOM() {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-tick';
    box.checked = this.on;
    box.tabIndex = -1;
    return box;
  }
  override ignoreEvent() {
    return false;
  }
}

const hidden = Decoration.replace({});
const LOOK: Record<string, Decoration> = {
  StrongEmphasis: Decoration.mark({ class: 'cm-b' }),
  Emphasis: Decoration.mark({ class: 'cm-i' }),
  Strikethrough: Decoration.mark({ class: 'cm-s' }),
  InlineCode: Decoration.mark({ class: 'cm-c' }),
};
const LINES: Record<string, string> = {
  ATXHeading1: 'cm-h1',
  ATXHeading2: 'cm-h2',
  ATXHeading3: 'cm-h3',
  ATXHeading4: 'cm-h3',
  ATXHeading5: 'cm-h3',
  ATXHeading6: 'cm-h3',
  Blockquote: 'cm-quote',
  FencedCode: 'cm-block',
  Table: 'cm-table',
  HorizontalRule: 'cm-rule',
};

/** What to draw over the text between two positions; `writing` when the person is in the editor. */
export function decorate(
  state: EditorState,
  writing: boolean,
  visible: readonly { from: number; to: number }[],
): DecorationSet {
  const { doc, selection } = state;
  const out: Range<Decoration>[] = [];
  const near = (from: number, to: number) =>
    writing && selection.ranges.some((r) => r.from <= to && r.to >= from);
  /** Whether the lines of this piece are left alone by the caret, so their signs may hide. */
  const quiet = (from: number, to = from) => !near(doc.lineAt(from).from, doc.lineAt(to).to);
  const hide = (from: number, to: number) => {
    if (to > from) out.push(hidden.range(from, to));
  };
  for (const { from, to } of visible)
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        const { name } = node;
        const line = LINES[name];
        if (line)
          for (let n = doc.lineAt(node.from).number; n <= doc.lineAt(node.to).number; n++)
            out.push(Decoration.line({ class: line }).range(doc.line(n).from));
        const look = LOOK[name];
        if (look) out.push(look.range(node.from, node.to));
        if (name === 'HeaderMark' && quiet(node.from)) {
          const space = doc.sliceString(node.to, node.to + 1) === ' ' ? 1 : 0;
          hide(node.from, node.to + space);
        } else if (
          (name === 'EmphasisMark' || name === 'StrikethroughMark' || name === 'QuoteMark') &&
          quiet(node.from)
        )
          hide(node.from, node.to);
        else if (name === 'CodeMark' && node.node.parent?.name === 'InlineCode') {
          if (quiet(node.from)) hide(node.from, node.to);
        } else if (name === 'Link' && node.node.getChild('URL')) {
          const marks = node.node.getChildren('LinkMark');
          const [open, close] = marks;
          if (!open || !close || doc.lineAt(node.from).number !== doc.lineAt(node.to).number)
            return;
          if (close.from > open.to)
            out.push(Decoration.mark({ class: 'cm-a' }).range(open.to, close.from));
          if (quiet(node.from)) {
            hide(open.from, open.to);
            hide(close.from, node.to);
          }
        } else if (name === 'ListMark' && node.node.parent?.parent?.name === 'BulletList') {
          const item = node.node.nextSibling;
          if (near(node.from, node.to)) return;
          // A check box stands for the sign of its line.
          if (item?.firstChild?.name === 'TaskMarker') hide(node.from, item.from);
          else out.push(Decoration.replace({ widget: new Bullet() }).range(node.from, node.to));
        } else if (name === 'TaskMarker' && !near(node.from, node.to))
          out.push(
            Decoration.replace({
              widget: new Tick(/x/i.test(doc.sliceString(node.from, node.to))),
            }).range(node.from, node.to),
          );
      },
    });
  return Decoration.set(out, true);
}

export const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = decorate(view.state, view.hasFocus, view.visibleRanges);
    }
    update(u: ViewUpdate) {
      if (
        u.docChanged ||
        u.viewportChanged ||
        u.selectionSet ||
        u.focusChanged ||
        syntaxTree(u.startState) !== syntaxTree(u.state)
      )
        this.decorations = decorate(u.state, u.view.hasFocus, u.view.visibleRanges);
    }
  },
  {
    decorations: (p) => p.decorations,
    eventHandlers: {
      // A box is ticked in place, without moving the caret to it.
      mousedown(event, view) {
        const box = event.target as HTMLElement;
        if (!box.classList.contains('cm-tick')) return false;
        const at = view.posAtDOM(box);
        const mark = view.state.sliceDoc(at, at + 3);
        if (!/^\[[ xX]\]$/.test(mark)) return false;
        event.preventDefault();
        view.dispatch({
          changes: { from: at + 1, to: at + 2, insert: mark[1] === ' ' ? 'x' : ' ' },
        });
        return true;
      },
    },
  },
);
