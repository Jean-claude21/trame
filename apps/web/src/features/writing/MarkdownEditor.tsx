import { useEffect, useRef, useState } from 'react';
import {
  acceptCompletion,
  autocompletion,
  completionKeymap,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap, placeholder as hint } from '@codemirror/view';
import { Icon, type IconName } from '@trame/design';
import { livePreview } from './livePreview.ts';
import { pasted } from './pasted.ts';
import type { TextEditorProps } from './TextEditor.tsx';
import { around, block, entryLink, link, paste, start, type Gesture } from './writing.ts';
import * as m from '@/paraglide/messages.js';

interface Offer {
  id: string;
  /** What the button shows: letters, or an icon. */
  sign?: string;
  icon?: IconName;
  name: string;
  keys?: string;
  do: Gesture;
}

/** What the bar and « / » offer, in one list. */
const gestures = (): Offer[] => [
  { id: 'title', sign: 'H1', name: m.write_title(), do: start('# ') },
  { id: 'subtitle', sign: 'H2', name: m.write_subtitle(), do: start('## ') },
  { id: 'bold', sign: 'B', name: m.write_bold(), keys: 'Ctrl B', do: around('**') },
  { id: 'italic', sign: 'I', name: m.write_italic(), keys: 'Ctrl I', do: around('*') },
  { id: 'list', icon: 'i-list', name: m.write_list(), do: start('- ') },
  { id: 'steps', icon: 'i-steps', name: m.write_steps(), do: start('1. ') },
  { id: 'tick', icon: 'i-tick', name: m.write_tick(), do: start('- [ ] ') },
  { id: 'quote', icon: 'i-quote', name: m.write_quote(), do: start('> ') },
  { id: 'link', icon: 'i-link', name: m.write_link(), keys: 'Ctrl K', do: link },
  {
    id: 'table',
    icon: 'i-table',
    name: m.write_table(),
    do: block('| A | B |\n| --- | --- |\n|  |  |', 2, 3),
  },
  { id: 'code', icon: 'i-code', name: m.write_code(), do: block('```\n\n```', 4) },
  { id: 'rule', icon: 'i-minus', name: m.write_rule(), do: block('---\n', 4) },
];

/** « / » at the start of a line or after a space: the same gestures, by name. */
function slash(context: CompletionContext): CompletionResult | null {
  const typed = context.matchBefore(/(^|\s)\/[\p{L}]*$/u);
  if (!typed) return null;
  const from = typed.from + typed.text.indexOf('/');
  return {
    from: from + 1,
    options: gestures().map((g) => ({
      label: g.name,
      apply: (view: EditorView, _c: unknown, _from: number, to: number) => {
        view.dispatch({ changes: { from, to } });
        view.dispatch(view.state.update(g.do(view.state), { userEvent: 'input' }));
      },
    })),
  };
}

/** « [[ » looks for an entry and links to it. */
const entries =
  (find: NonNullable<TextEditorProps['findEntries']>) =>
  async (context: CompletionContext): Promise<CompletionResult | null> => {
    const typed = context.matchBefore(/\[\[[^[\]\n]{0,60}$/);
    if (!typed) return null;
    const found = await find(typed.text.slice(2).trim());
    if (context.aborted) return null;
    return {
      from: typed.from + 2,
      filter: false,
      options: found.map((e) => ({
        label: e.title,
        detail: e.type,
        apply: (view: EditorView, _c: unknown, _from: number, to: number) => {
          const insert = entryLink(e.id, e.title);
          view.dispatch({
            changes: { from: typed.from, to, insert },
            selection: { anchor: typed.from + insert.length },
          });
        },
      })),
    };
  };

/** The editor itself, loaded only when someone writes (see `TextEditor`). */
export default function MarkdownEditor({
  value,
  label,
  onChange,
  placeholder,
  findEntries,
  max,
  tall,
}: TextEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef({ onChange, findEntries });
  latest.current = { onChange, findEntries };
  const [wide, setWide] = useState(false);
  const bar = gestures();

  useEffect(() => {
    const run = (gesture: Gesture) => (v: EditorView) => {
      v.dispatch(v.state.update(gesture(v.state), { userEvent: 'input', scrollIntoView: true }));
      return true;
    };
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(),
          markdown({ base: markdownLanguage }),
          EditorView.lineWrapping,
          livePreview,
          autocompletion({
            icons: false,
            override: [
              slash,
              (c) => (latest.current.findEntries ? entries(latest.current.findEntries)(c) : null),
            ],
          }),
          Prec.high(
            keymap.of([
              { key: 'Tab', run: acceptCompletion },
              { key: 'Mod-b', run: run(around('**')) },
              { key: 'Mod-i', run: run(around('*')) },
              { key: 'Mod-k', run: run(link), stopPropagation: true },
              {
                key: 'Mod-Enter',
                run: (v) => {
                  v.dom.closest('form')?.requestSubmit();
                  return true;
                },
              },
            ]),
          ),
          keymap.of([...completionKeymap, ...historyKeymap, ...defaultKeymap]),
          EditorView.contentAttributes.of({
            'aria-label': label,
            'aria-multiline': 'true',
            spellcheck: 'true',
          }),
          ...(placeholder ? [hint(placeholder)] : []),
          EditorView.domEventHandlers({
            paste: (event, v) => {
              const data = event.clipboardData;
              const plain = data?.getData('text/plain').trim() ?? '';
              const { from, to } = v.state.selection.main;
              // An address pasted over words makes them a link.
              const text =
                from !== to && /^https?:\/\/\S+$/.test(plain)
                  ? `[${v.state.sliceDoc(from, to)}](${plain})`
                  : pasted(data?.getData('text/html') ?? '');
              if (!text) return false;
              event.preventDefault();
              v.dispatch(paste(text)(v.state), {
                userEvent: 'input.paste',
                scrollIntoView: true,
              });
              return true;
            },
          }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) latest.current.onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      view.current = null;
      editor.destroy();
    };
    // Created once; a value set from outside is handled below.
  }, []);

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value)
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return (
    <div
      className={`mded${wide ? ' wide' : ''}${tall ? ' tall' : ''}`}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !wide || e.defaultPrevented) return;
        e.stopPropagation();
        setWide(false);
      }}
    >
      <div className="mded-bar" role="toolbar" aria-label={m.write_bar()}>
        {bar.map((g) => (
          <button
            key={g.id}
            type="button"
            className={`mded-b b-${g.id}`}
            aria-label={g.name}
            title={g.keys ? `${g.name} · ${g.keys}` : g.name}
            // The caret stays in the text.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const v = view.current;
              if (!v) return;
              v.dispatch(v.state.update(g.do(v.state), { userEvent: 'input' }));
              v.focus();
            }}
          >
            {g.icon ? <Icon name={g.icon} /> : g.sign}
          </button>
        ))}
        <button
          type="button"
          className="mded-b grow"
          aria-pressed={wide}
          aria-label={wide ? m.write_narrow() : m.write_wide()}
          title={wide ? m.write_narrow() : m.write_wide()}
          onClick={() => {
            setWide(!wide);
            view.current?.focus();
          }}
        >
          <Icon name={wide ? 'i-x' : 'i-expand'} />
        </button>
      </div>
      <div ref={host} className="mded-t" />
      {max && value.length > max * 0.9 ? (
        <small className={value.length > max ? 'ferr' : 'muted'}>
          {m.write_length({ count: value.length, max })}
        </small>
      ) : null}
    </div>
  );
}
