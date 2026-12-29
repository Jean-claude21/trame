import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { pictureId, pieceOf, PLACE, type Block } from '@trame/render';
import { Icon } from '@trame/design';
import { Framed } from './Framed.tsx';
import { useLook } from './look.ts';
import * as m from '@/paraglide/messages.js';

type Fence = Readonly<Extract<Block, { kind: 'code' }>>;

/**
 * How an answer shows a drawing by its id, with what one can do on it; undefined leaves it to the
 * fence itself. Outside an answer there is none: diagrams draw plainly, placed drawings stay out.
 */
export const Placing = createContext<((id: string) => ReactNode | undefined) | null>(null);
/** Whether the parts of a drawing can be touched here. */
export const Touching = createContext(false);

function Placed({ text }: Fence) {
  return useContext(Placing)?.(text.trim()) ?? null;
}

/** A drawing: in an answer, with what one can do on it; elsewhere, plainly. */
function Drawn({ as: Plain, ...b }: Fence & { as: (b: Fence) => ReactNode }) {
  const place = useContext(Placing);
  // Half a drawing is not one: it shows once whole.
  if (b.open) return <p className="fence-wait">{m.fence_coming()}</p>;
  return place?.(pictureId(b.text)) ?? <Plain {...b} />;
}

/** The least a drawing is reduced to. */
const SMALLEST = 0.65;

function Canvas(b: Fence) {
  const box = useRef<HTMLDivElement>(null);
  const look = useLook();
  const touching = useContext(Touching);
  const [room, setRoom] = useState(0);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const el = box.current?.parentElement;
    if (!el) return;
    // By steps: a scrollbar coming or going does not draw it again.
    const watch = new ResizeObserver(([e]) => setRoom(Math.floor(e!.contentRect.width / 40) * 40));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!room) return;
    let here = true;
    pieceOf(b.lang)!.svg!(b.text, look, room).then(
      ({ svg, width }) => {
        if (!here || !box.current) return;
        setLost(false);
        const drawn = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
        drawn.setAttribute('role', 'group');
        // Made to hold in the page, down to where its words stop being readable: then it slides.
        drawn.style.width = `${width}px`;
        drawn.style.maxWidth = '100%';
        drawn.style.minWidth = `${Math.round(width * SMALLEST)}px`;
        if (touching) markParts(drawn);
        box.current.replaceChildren(document.importNode(drawn, true));
      },
      () => here && setLost(true),
    );
    return () => {
      here = false;
    };
  }, [b.lang, b.text, look, room, touching]);
  return (
    <>
      <div className="canvas" ref={box} hidden={lost} />
      {lost ? (
        <>
          <p className="fence-lost">{m.fence_lost()}</p>
          <Code {...b} />
        </>
      ) : null}
    </>
  );
}

/** Each thing a drawing names can be touched, by its words. */
function markParts(svg: Element) {
  for (const g of svg.querySelectorAll('[data-ast^="n:"], .node, g.actor-top, .taskWrapper')) {
    const words = [...g.querySelectorAll('tspan, text:not(:has(tspan))')]
      .map((t) => t.textContent.trim())
      .filter(Boolean);
    const label = (words[0] ?? '').slice(0, 120);
    if (!label || g.parentElement?.closest('[data-part]')) continue;
    g.setAttribute('data-part', label);
    g.setAttribute('role', 'button');
    g.setAttribute('tabindex', '0');
    g.setAttribute('aria-label', words.join(', '));
  }
}

/** What letters a piece is set in, once its reader is there; its own words until then or for want of it. */
function useSet(lang: string, text: string, wide: boolean): string | null {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    Promise.all([pieceOf(lang)!.html!(text, wide), import('katex/dist/katex.min.css')]).then(
      ([made]) => here && setHtml(made),
      () => here && setHtml(null),
    );
    return () => {
      here = false;
    };
  }, [lang, text, wide]);
  return html;
}
function Formula({ lang, text }: Fence) {
  const html = useSet(lang, text, true);
  return html ? (
    // Made by the formula reader from the text alone: it writes no tag of the text.
    <div className="formula" tabIndex={0} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <p className="formula">{pieceOf(lang)!.words(text)}</p>
  );
}
/** A formula inside a sentence. */
export function Sign({ text }: Readonly<{ text: string }>) {
  const html = useSet('math', text, false);
  return html ? (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <>{pieceOf('math')!.words(text)}</>
  );
}

/** Past this, colouring would be felt while scrolling. */
const MOST_COLOURED = 30_000;
/** Words kept exactly, coloured when their language is known, with the way to take them. */
function Code({ text, lang }: Fence) {
  const [taken, setTaken] = useState(false);
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    if (lang && text.length < MOST_COLOURED)
      void import('highlight.js/lib/common').then(({ default: reader }) => {
        if (here && reader.getLanguage(lang))
          setHtml(reader.highlight(text, { language: lang, ignoreIllegals: true }).value);
      });
    return () => {
      here = false;
    };
  }, [text, lang]);
  return (
    <div className="fence">
      <div className="fence-h">
        <span>{lang}</span>
        <button
          type="button"
          className="iconbtn"
          aria-label={taken ? m.copied() : m.copy_code()}
          title={taken ? m.copied() : m.copy_code()}
          onClick={() =>
            void navigator.clipboard.writeText(text).then(() => {
              setTaken(true);
              setTimeout(() => setTaken(false), 1500);
            })
          }
        >
          <Icon name={taken ? 'i-check' : 'i-copy'} />
        </button>
      </div>
      <pre tabIndex={0}>
        {html === null ? (
          <code>{text}</code>
        ) : (
          // The colourer escapes the text and adds only its own spans.
          <code dangerouslySetInnerHTML={{ __html: html }} />
        )}
      </pre>
    </div>
  );
}

/** What draws a fence, by the language it names. An unknown one is shown as it is written. */
const FENCES: Record<string, (b: Fence) => ReactNode> = {
  [PLACE]: Placed,
  mermaid: (b) => <Drawn {...b} as={Canvas} />,
  math: Formula,
  page: (b) => <Drawn {...b} as={Framed} />,
};

export function fence(b: Fence): ReactNode {
  const Draw = Object.hasOwn(FENCES, b.lang) ? FENCES[b.lang]! : Code;
  return <Draw {...b} />;
}
