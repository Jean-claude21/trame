import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { call } from '@/shared/data/api.ts';
import type { Entry } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { titleOf, typeById } from '@/shared/words/format.ts';
import { Markdown } from '@/render/Markdown.tsx';

export interface TextEditorProps {
  value: string;
  /** What is written here, read aloud. */
  label: string;
  onChange: (text: string) => void;
  placeholder?: string | undefined;
  /** Entries « [[ » may link to; without it, « [[ » is only text. */
  findEntries?: (words: string) => Promise<{ id: string; title: string; type: string }[]>;
  /** The most characters kept. */
  max?: number;
  tall?: boolean;
}

const Editor = lazy(() => import('./MarkdownEditor.tsx'));

/**
 * Where a long text is written (spec 036): an entry, a skill, a Markdown file. The editor loads when
 * it is needed; until then, the text is in a plain box and can already be written.
 */
export function TextEditor(props: Omit<TextEditorProps, 'findEntries'>) {
  const { space, structure } = useConsole();
  const findEntries = useCallback(
    async (words: string) => {
      const path = words ? `search?q=${encodeURIComponent(words)}` : 'entries?limit=12';
      // Only what is shared with them can be named there.
      if (space.shared) return [];
      const { entries } = await call<{ entries: Entry[] }>('GET', `/v1/spaces/${space.id}/${path}`);
      return entries.map((e) => ({
        id: e.id,
        title: titleOf(e),
        type: typeById(structure, e.typeId)?.name ?? '',
      }));
    },
    [space.id, space.shared, structure],
  );
  const plain = (
    <textarea
      className="finp mded-plain"
      rows={8}
      aria-label={props.label}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
  // The editor lives in the browser only: a page sent by the server shows the plain box first.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return plain;
  return (
    <Suspense fallback={plain}>
      <Editor {...props} findEntries={findEntries} />
    </Suspense>
  );
}

/** A long text read in the console: links to entries open them; boxes tick when `onTick` is given. */
export function LongText({
  text,
  onTick,
}: Readonly<{ text: string; onTick?: ((line: number) => void) | undefined }>): ReactNode {
  const navigate = useNavigate();
  return (
    <Markdown
      text={text}
      onTick={onTick}
      onEntry={(id) =>
        void navigate({
          to: '.',
          search: (prev: Record<string, unknown>) => ({ ...prev, e: id, f: undefined }),
        })
      }
    />
  );
}
