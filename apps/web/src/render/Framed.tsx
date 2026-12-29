import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { framed, type PageColours } from '@trame/render';
import { useLook } from './look.ts';
import * as m from '@/paraglide/messages.js';

/** Where the sentence a page proposes goes: a field the person sends or not. None: nowhere. */
export const Saying = createContext<((words: string) => void) | null>(null);

/** What a page calls each colour, and which of ours it is. */
const OURS: Record<keyof PageColours, string> = {
  '--text': '--text',
  '--text-2': '--text-2',
  '--card': '--card',
  '--soft': '--section',
  '--line': '--b2',
  '--accent': '--acc-fill',
  '--accent-text': '--acc-ink',
  '--good': '--green',
  '--bad': '--red',
  '--c1': '--c1',
  '--c2': '--c2',
  '--c3': '--c3',
  '--c4': '--c4',
};
function colours(): PageColours {
  const now = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    Object.entries(OURS).map(([name, ours]) => [name, now.getPropertyValue(ours).trim()]),
  ) as PageColours;
}
const lookNow = () =>
  getComputedStyle(document.documentElement).colorScheme.includes('dark') ? 'dark' : 'light';
/** The page as a file of its own, in the colours seen; the same rules hold in it. */
export const pageFile = (source: string) =>
  new Blob([framed(source, lookNow(), colours())], { type: 'text/html;charset=utf-8' });

const MOST_SAID = 300;

/**
 * A page the AI wrote, in a frame without our origin: it sees neither the account, nor this page, nor
 * what the browser keeps. It only says its height, and a sentence to propose after a touch.
 */
export function Framed({ text }: Readonly<{ text: string }>) {
  const frame = useRef<HTMLIFrameElement>(null);
  const say = useContext(Saying);
  const look = useLook();
  const [height, setHeight] = useState(160);
  const [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  // Built once: a change of colours is told to it, so that what was set in it stays.
  const page = useMemo(() => (here ? framed(text, lookNow(), colours()) : ''), [here, text]);
  const paint = () =>
    frame.current?.contentWindow?.postMessage({ look: lookNow(), colours: colours() }, '*');
  useEffect(paint, [look]);
  useEffect(() => {
    const hear = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const { height: tall, say: words } = (e.data ?? {}) as { height?: unknown; say?: unknown };
      if (typeof tall === 'number' && Number.isFinite(tall))
        setHeight(Math.max(48, Math.min(4000, Math.ceil(tall))));
      // Only from a touch of the person, and only as a sentence they may send.
      const touched =
        navigator.userActivation?.isActive && document.activeElement === frame.current;
      if (typeof words === 'string' && words.trim() && touched)
        say?.(words.replace(/\s+/g, ' ').trim().slice(0, MOST_SAID));
    };
    addEventListener('message', hear);
    return () => removeEventListener('message', hear);
  }, [say]);
  return page ? (
    <iframe
      ref={frame}
      className="framed"
      title={m.talk_v_page()}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      allow=""
      srcDoc={page}
      style={{ height }}
      onLoad={paint}
    />
  ) : null;
}
