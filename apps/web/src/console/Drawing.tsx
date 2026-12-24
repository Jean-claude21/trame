import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { Icon } from '@trame/design';
import { asDocument, fileFormats, type FileFormat, type Visual } from '@trame/contracts';
import { canApply, canPropose, dropFile, makeFile } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { saveFile } from './csv.ts';
import { useTalk, type Shown } from './talk.ts';
import { VisualBlock, visualName } from './VisualBlock.tsx';
import * as m from '@/paraglide/messages.js';

/** Already Trame's own, or only a question: nothing to file, nothing to keep. */
const LIVE = new Set<Visual['kind']>(['entries', 'view', 'question']);

/** Nothing in them is an entry to be: they are read, or taken away. */
const MADE = new Set<Visual['kind']>(['chart', 'figures', 'document', 'images']);
const FORMAT: Record<FileFormat, string> = {
  pdf: 'PDF',
  docx: 'Word',
  xlsx: 'Excel',
  csv: 'CSV',
  md: 'Markdown',
};

/** Whether a drawing may become something real: not what already is, nor what already waits. */
const canMake = (v: Visual) =>
  v.kind === 'structure'
    ? !v.held && !v.collections.some((c) => c.mark)
    : !LIVE.has(v.kind) && !MADE.has(v.kind);

/**
 * A drawing one works with (spec 054): touch a part to ask about it or change it, make it real, keep
 * its picture. The same in an answer, opened large and in the desktop window.
 */
export function Drawing({
  shown,
  className,
  onGrow,
  onClose,
}: Readonly<{
  shown: Extract<Shown, { kind: 'visual' }>;
  className: string;
  onGrow?: () => void;
  onClose?: () => void;
}>) {
  const talk = useTalk();
  const { space, structure, submit, toast } = useConsole();
  const surface = useRef<HTMLDivElement>(null);
  const [touched, setTouched] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { visual } = shown;
  const live = LIVE.has(visual.kind);
  const busy = talk.work !== null && !talk.call;

  useEffect(() => {
    if (surface.current) surface.current.scrollTop = 0;
    setTouched(null);
  }, [shown.id]);
  useEffect(() => {
    for (const e of surface.current?.querySelectorAll<HTMLElement>('[data-part]') ?? [])
      e.toggleAttribute('data-on', e.dataset.part === touched);
  }, [touched, visual]);

  const touch = (e: SyntheticEvent) => {
    const at = (e.target as HTMLElement).closest<HTMLElement>('[data-part]');
    // Words being selected are not a touch.
    if (!at || live || String(getSelection() ?? '')) return;
    e.preventDefault();
    const next = touched === at.dataset.part ? null : (at.dataset.part ?? null);
    setTouched(next);
    talk.mind(next ? shown.id : null);
  };
  const say = (words: string) => {
    setTouched(null);
    void talk.send(words);
  };
  const picture = async (use: (png: Blob, name: string) => Promise<void> | void) => {
    const el = surface.current?.querySelector<HTMLElement>('.vis');
    if (!el || saving) return;
    setSaving(true);
    // The picture is the drawing alone, without what is being touched.
    setTouched(null);
    (document.activeElement as HTMLElement | null)?.blur();
    await new Promise(requestAnimationFrame);
    try {
      const { toBlob } = await import('html-to-image');
      const png = await toBlob(el, {
        pixelRatio: 2,
        width: el.scrollWidth + 48,
        height: el.scrollHeight + 48,
        backgroundColor: getComputedStyle(document.body).getPropertyValue('--panel').trim(),
        style: { padding: '24px', margin: '0' },
      });
      if (!png) throw new Error('empty');
      const name = visualName(visual, structure)
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .slice(0, 80)
        .trim();
      await use(png, `${name}.png`);
    } catch (error) {
      toast(error instanceof Error && 'code' in error ? failure(error) : m.talk_keep_failed(), {
        refused: true,
      });
    } finally {
      setSaving(false);
    }
  };
  const download = () => picture((png, name) => saveFile(name, png));
  const keep = async (made: File) => {
    const { name } = made;
    const kept = await dropFile(space.id, made);
    if ('duplicate' in kept) toast(m.toast_file_known({ name }));
    else
      await submit(
        { ops: [{ op: 'file.add', upload: kept.upload }] },
        m.toast_file_added({ name }),
      );
  };
  const file = () => picture((png, name) => keep(new File([png], name, { type: 'image/png' })));

  // What it holds can also be taken as a file, in the formats that suit it.
  const paper = asDocument(visual, visualName(visual, structure));
  const formats = paper ? fileFormats(paper) : [];
  const isPaper = visual.kind === 'document';
  const [making, setMaking] = useState<FileFormat | 'keep' | null>(null);
  const make = async (format: FileFormat, use: (made: File) => Promise<void> | void) => {
    try {
      await use(await makeFile(space.id, paper!, format));
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setMaking(null);
    }
  };

  return (
    <>
      <div
        className={className}
        ref={surface}
        role="region"
        aria-label={m.talk_shown()}
        tabIndex={0}
        onClick={touch}
        onKeyDown={(e) => {
          if (
            (e.key === 'Enter' || e.key === ' ') &&
            (e.target as HTMLElement).dataset.part !== undefined
          )
            touch(e);
          if (e.key === 'Escape' && touched) {
            e.stopPropagation();
            setTouched(null);
            talk.mind(null);
          }
        }}
      >
        <VisualBlock key={shown.id} visual={visual} />
      </div>
      {live && !onGrow && !onClose ? null : (
        <div className="acts-d">
          {touched ? (
            <>
              <span className="on-part" role="status">
                {touched}
              </span>
              <button
                type="button"
                className="btn sm"
                disabled={busy}
                onClick={() => say(m.talk_part_more_say({ part: touched }))}
              >
                {m.talk_part_more()}
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  talk.write(m.talk_part_edit_say({ part: touched }));
                  setTouched(null);
                }}
              >
                {m.talk_part_edit()}
              </button>
              <button
                type="button"
                className="iconbtn"
                aria-label={m.talk_part_close()}
                title={m.talk_part_close()}
                onClick={() => {
                  setTouched(null);
                  talk.mind(null);
                }}
              >
                <Icon name="i-x" />
              </button>
            </>
          ) : (
            <>
              {canMake(visual) && canPropose(space.role) ? (
                <button
                  type="button"
                  className="btn sm"
                  disabled={busy}
                  onClick={() =>
                    say(visual.kind === 'structure' ? m.talk_make_app_say() : m.talk_make_say())
                  }
                >
                  {visual.kind === 'structure' ? m.talk_make_app() : m.talk_make()}
                </button>
              ) : null}
              {formats.length ? <span className="take">{m.paper_take_in()}</span> : null}
              {formats.map((f) => (
                <button
                  key={f}
                  type="button"
                  className="btn sm"
                  aria-label={m.paper_take({ format: FORMAT[f] })}
                  title={m.paper_take({ format: FORMAT[f] })}
                  aria-busy={making === f}
                  disabled={making !== null}
                  onClick={() => {
                    setMaking(f);
                    void make(f, (made) => saveFile(made.name, made));
                  }}
                >
                  {FORMAT[f]}
                </button>
              ))}
              <span className="sp" />
              {canApply(space.role) && !live ? (
                <button
                  type="button"
                  className="iconbtn"
                  aria-label={isPaper ? m.paper_keep() : m.talk_keep_file()}
                  title={isPaper ? m.paper_keep() : m.talk_keep_file()}
                  disabled={saving || making !== null}
                  onClick={() => {
                    if (!isPaper) return void file();
                    setMaking('keep');
                    void make(formats[0]!, keep);
                  }}
                >
                  <Icon name="i-file" />
                </button>
              ) : null}
              {isPaper || live ? null : (
                <button
                  type="button"
                  className="iconbtn"
                  aria-label={m.talk_keep_image()}
                  title={m.talk_keep_image()}
                  disabled={saving}
                  onClick={() => void download()}
                >
                  <Icon name="i-save" />
                </button>
              )}
              {onGrow || onClose ? (
                <button type="button" className="btn sm ghost" onClick={onGrow ?? onClose}>
                  {onGrow ? m.drawn_grow() : m.drawn_shrink()}
                </button>
              ) : null}
            </>
          )}
        </div>
      )}
    </>
  );
}
