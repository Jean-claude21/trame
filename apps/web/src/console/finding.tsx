import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon, type IconName } from '@trame/design';
import { call, canPropose, type Entry } from './api.ts';
import { useConsole } from './context.tsx';
import { quickValues, titleOf, typeById } from './format.ts';
import { allHolders, holderOfType, type Holder, HolderMark } from './holders.tsx';
import * as m from '@/paraglide/messages.js';

/** A file found by search (server `FileHit`). */
interface FileHit {
  id: string;
  name: string;
  mime: string;
  path: string;
  snippet: string;
}

export interface Row {
  key: string;
  icon: IconName;
  /** A topic wears its own mark. */
  holder?: Holder;
  label: string;
  /** Text shown on the right: where it is, or the read text around the word. */
  hint: string;
  run: () => void;
}

/** What a row shows first: the topic's own mark, or a plain sign. */
export const RowMark = ({ row }: Readonly<{ row: Row }>) =>
  row.holder ? <HolderMark holder={row.holder} /> : <Icon name={row.icon} />;

/** Folds one piece of text as the server does: lower case, no accents, œ/æ/ß spelled out. */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/[’‘]/g, "'")
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

const words = (query: string) => fold(query).split(/\s+/).filter(Boolean).slice(0, 8);

/** The text with the first place of each word marked (mockup `.po em`), accents ignored. */
export function Marked({ text, query }: Readonly<{ text: string; query: string }>) {
  const marks: [number, number][] = [];
  if (query.trim()) {
    // Folded text, with the index in the original text of each folded character.
    let folded = '';
    const at: number[] = [];
    for (let i = 0; i < text.length; i++) {
      const f = fold(text[i]!);
      folded += f;
      for (let k = 0; k < f.length; k++) at.push(i);
    }
    for (const word of words(query)) {
      const found = folded.indexOf(word);
      if (found < 0) continue;
      const start = at[found]!;
      const end = at[found + word.length - 1]! + 1;
      if (!marks.some(([s, e]) => start < e && end > s)) marks.push([start, end]);
    }
    marks.sort((a, b) => a[0] - b[0]);
  }
  const parts: ReactNode[] = [];
  let from = 0;
  for (const [start, end] of marks) {
    parts.push(text.slice(from, start), <em key={start}>{text.slice(start, end)}</em>);
    from = end;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

/** What words find in the space, the note they can become, and the pages (specs 010 and 117). */
export function useFinding(query: string, onDone: () => void): { title: string; rows: Row[] }[] {
  const { space, structure, submit } = useConsole();
  const navigate = useNavigate();
  const [found, setFound] = useState<{ q: string; entries: Entry[]; files: FileHit[] } | null>(
    null,
  );

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setFound(null);
      return;
    }
    let live = true;
    const wait = setTimeout(async () => {
      try {
        const result = await call<{ entries: Entry[]; files: FileHit[] }>(
          'GET',
          `/v1/spaces/${space.id}/search?q=${encodeURIComponent(q)}`,
        );
        if (live) setFound({ q, ...result });
      } catch {
        if (live) setFound({ q, entries: [], files: [] });
      }
    }, 140);
    return () => {
      live = false;
      clearTimeout(wait);
    };
  }, [query, space.id]);

  const go = (to: string, search?: Record<string, string>, app?: string) => {
    onDone();
    void navigate({ to, params: { space: space.id, app, type: app }, search } as never);
  };
  /** An app's screen, or a collection's own when it stands alone (spec 021). */
  const goTo = (holder: Holder, search?: Record<string, string>) =>
    go(holder.app ? '/s/$space/app/$app' : '/s/$space/c/$type', search, holder.id);
  const capture = typeById(structure, space.captureTypeId);

  return useMemo(() => {
    const q = query.trim();
    const out: { title: string; rows: Row[] }[] = [];
    if (q) {
      const hits: Row[] = [];
      const ready = found && found.q === q;
      for (const file of ready ? found.files : []) {
        const inName = words(q).every((w) => fold(file.name).includes(w));
        hits.push({
          key: `f:${file.id}`,
          icon: 'i-file',
          label: file.name,
          hint:
            !inName && file.snippet
              ? m.palette_snippet({ text: file.snippet })
              : `${m.palette_file()} · ${file.path}`,
          run: () => go('/s/$space/files', { f: file.id }),
        });
      }
      for (const entry of ready ? found.entries : []) {
        const type = structure.types.find((t) => t.id === entry.typeId);
        const app = type && structure.apps.find((a) => a.id === type.appId);
        if (!type) continue;
        hits.push({
          key: `e:${entry.id}`,
          icon: 'i-file',
          label: titleOf(entry),
          hint: app ? `${app.name} · ${type.name}` : type.name,
          run: () => goTo(holderOfType(structure, type), { e: entry.id }),
        });
      }
      const jot: Row[] =
        canPropose(space.role) && capture
          ? [
              {
                key: 'note',
                icon: 'i-plus',
                label: m.palette_jot({ text: q }),
                hint: m.palette_jot_hint({ name: capture.name }),
                run: () => {
                  onDone();
                  void submit(
                    {
                      ops: [
                        { op: 'entry.create', type: capture.id, values: quickValues(capture, q) },
                      ],
                    },
                    m.toast_note_kept(),
                  );
                },
              },
            ]
          : [];
      const shown = hits.slice(0, 8);
      if (!ready) {
        if (jot.length) out.push({ title: m.palette_jot_group(), rows: jot });
      } else if (shown.length && q.split(/\s+/).length >= 3) {
        if (jot.length) out.push({ title: m.palette_jot_group(), rows: jot });
        out.push({ title: m.palette_found(), rows: shown });
      } else if (shown.length) {
        out.push({ title: m.palette_found(), rows: shown });
        if (jot.length) out.push({ title: m.palette_jot_group(), rows: jot });
      } else {
        out.push({
          title: jot.length ? m.palette_nothing_jot() : m.palette_nothing(),
          rows: jot,
        });
      }
    }
    out.push({
      title: m.palette_go(),
      rows: [
        {
          key: 'go:home',
          icon: 'i-home',
          label: m.nav_home(),
          hint: '',
          run: () => go('/s/$space'),
        },
        {
          key: 'go:mail',
          icon: 'i-mail',
          label: m.nav_mail(),
          hint: '',
          run: () => go('/s/$space/mail'),
        },
        {
          key: 'go:agenda',
          icon: 'i-cal',
          label: m.nav_agenda(),
          hint: '',
          run: () => go('/s/$space/agenda'),
        },
        {
          key: 'go:files',
          icon: 'i-file',
          label: m.nav_files(),
          hint: '',
          run: () => go('/s/$space/files'),
        },
        {
          key: 'go:history',
          icon: 'i-hist',
          label: m.nav_history(),
          hint: '',
          run: () => go('/s/$space/history'),
        },
        ...allHolders(structure).map((holder): Row => ({
          key: `go:${holder.id}`,
          icon: holder.app ? 'i-apps' : 'i-inbox',
          holder,
          label: holder.name,
          hint: holder.app ? m.palette_app() : m.collection_alone(),
          run: () => goTo(holder),
        })),
        {
          key: 'go:settings',
          icon: 'i-gear',
          label: m.nav_settings(),
          hint: '',
          run: () => go('/s/$space/settings'),
        },
      ] satisfies Row[],
    });
    return out;
  }, [query, found, structure, space.id, space.role, space.captureTypeId]);
}
