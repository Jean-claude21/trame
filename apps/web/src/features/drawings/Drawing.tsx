import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { Icon } from '@trame/design';
import { asDocument, fileFormats, loneFence, type FileFormat } from '@trame/contracts';
import { ApiError, dropFile, makeFile } from '@/shared/data/api.ts';
import { canApply, canPropose } from '@/shared/data/shapes.ts';
import { Drop } from '@/shared/ui/Drop.tsx';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { saveFile } from '@/shared/words/csv.ts';
import { useTalk, type Shown } from '@/shared/data/talk.ts';
import { framedIn, shapeOf, VisualBlock, visualName } from './VisualBlock.tsx';
import { Touching } from '@/render/fences.tsx';
import { pageFile, Saying } from '@/render/Framed.tsx';
import * as m from '@/paraglide/messages.js';

type As = FileFormat | 'image' | 'page';
const FORMAT: Record<FileFormat, string> = {
  pdf: 'PDF',
  docx: 'Word',
  xlsx: 'Excel',
  csv: 'CSV',
  md: 'Markdown',
};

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
  const shape = shapeOf(visual);
  const framed = framedIn(visual);
  const live = Boolean(shape.live);
  const real = shape.make?.(visual) ?? null;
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
  /** The drawing alone, as a picture, without what is being touched. */
  const picture = async (): Promise<File> => {
    const el = surface.current?.querySelector<HTMLElement>('.vis');
    if (!el) throw new Error('empty');
    setTouched(null);
    (document.activeElement as HTMLElement | null)?.blur();
    await new Promise(requestAnimationFrame);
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
    return new File([png], `${name}.png`, { type: 'image/png' });
  };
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

  // What it holds can also be taken as a file, in the formats that suit it.
  // A diagram alone is a picture, not a page.
  const paper = loneFence(visual) ? null : asDocument(visual, visualName(visual, structure));
  const formats = paper ? fileFormats(paper) : [];
  const isPaper = paper?.kind === visual.kind;
  const choices: As[] = [
    ...(isPaper || live ? [] : framed === null ? (['image'] as const) : (['page'] as const)),
    ...formats,
  ];
  const save = async (as: As, to: { here: boolean; trame: boolean }) => {
    if (saving) return;
    setSaving(true);
    try {
      const made =
        as === 'image'
          ? await picture()
          : as === 'page'
            ? new File([pageFile(framed!)], `${m.talk_v_page()}.html`, { type: 'text/html' })
            : await makeFile(space.id, paper!, as);
      if (to.here) saveFile(made.name, made);
      if (to.trame) await keep(made);
      else toast(m.saved_here({ name: made.name }));
    } catch (error) {
      toast(error instanceof ApiError ? failure(error) : m.talk_keep_failed(), { refused: true });
    } finally {
      setSaving(false);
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
        <Touching.Provider value={!live}>
          <Saying.Provider value={talk.write}>
            <VisualBlock key={shown.id} visual={visual} />
          </Saying.Provider>
        </Touching.Provider>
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
              {real && canPropose(space.role) ? (
                <button
                  type="button"
                  className="btn sm"
                  disabled={busy}
                  onClick={() => say(real.say)}
                >
                  {real.label}
                </button>
              ) : null}
              <span className="sp" />
              {choices.length ? (
                <SaveButton
                  choices={choices}
                  busy={saving}
                  keeps={canApply(space.role)}
                  onSave={(as, to) => void save(as, to)}
                />
              ) : null}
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

const AS = (as: As) =>
  as === 'image' ? m.save_as_image() : as === 'page' ? m.save_as_page() : FORMAT[as];

/** One button, its choices written: in what format, and where (spec 073). */
function SaveButton({
  choices,
  busy,
  keeps,
  onSave,
}: Readonly<{
  choices: As[];
  busy: boolean;
  keeps: boolean;
  onSave: (as: As, to: { here: boolean; trame: boolean }) => void;
}>) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [as, setAs] = useState<As>(choices[0]!);
  const picked = choices.includes(as) ? as : choices[0]!;
  const go = (here: boolean, trame: boolean) => () => {
    setOpen(false);
    onSave(picked, { here, trame });
  };
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="btn sm"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-busy={busy}
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        <Icon name="i-save" />
        {m.save()}
      </button>
      {open ? (
        <Drop label={m.save()} anchor={anchor} onClose={() => setOpen(false)}>
          {choices.length > 1 ? (
            <div className="drop-as" role="radiogroup" aria-label={m.save_format()}>
              {choices.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={c === picked}
                  className={c === picked ? 'on' : ''}
                  onClick={() => setAs(c)}
                >
                  {AS(c)}
                </button>
              ))}
            </div>
          ) : null}
          <button className="opt" type="button" onClick={go(true, false)}>
            <Icon name="i-save" />
            <span>
              <b>{m.save_here()}</b>
              <small>{m.save_here_hint()}</small>
            </span>
          </button>
          {keeps && picked !== 'page' ? (
            <>
              <button className="opt" type="button" onClick={go(false, true)}>
                <Icon name="i-file" />
                <span>
                  <b>{m.save_trame()}</b>
                  <small>{m.save_trame_hint()}</small>
                </span>
              </button>
              <button className="opt" type="button" onClick={go(true, true)}>
                <Icon name="i-copy" />
                <span>
                  <b>{m.save_both()}</b>
                </span>
              </button>
            </>
          ) : null}
        </Drop>
      ) : null}
    </>
  );
}
