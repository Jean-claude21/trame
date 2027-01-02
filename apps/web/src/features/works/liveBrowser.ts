import { useEffect, useRef, useState, type RefObject } from 'react';
import { call } from '@/shared/data/api.ts';
import { failure } from '@/shared/data/context.tsx';

/** What the machine says of its page, and of who has the hand. */
export interface Live {
  at: string;
  title: string;
  who: 'trame' | 'person';
  /** The hand is on this very screen. */
  mine: boolean;
  w: number;
  h: number;
}
const KEYS = /^(Enter|Backspace|Delete|Tab|Escape|Arrow\w+|Home|End)$/;

/**
 * The live page of the person's own browser (spec 109). What they touch and type goes straight from here
 * to that machine: none of it passes through Trame's server.
 */
export function useLiveBrowser(
  screen: RefObject<HTMLCanvasElement | null>,
  keys: RefObject<HTMLTextAreaElement | null>,
) {
  const [live, setLive] = useState<Live | null>(null);
  const [seen, setSeen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const line = useRef<WebSocket | null>(null);
  const now = useRef<Live | null>(null);
  const holds = useRef(false);
  const send = (m: Record<string, unknown>) => {
    if (line.current?.readyState === 1) line.current.send(JSON.stringify(m));
  };
  const room = () => {
    const box = screen.current?.parentElement;
    return { w: box?.clientWidth ?? 1280, h: box?.clientHeight ?? 800 };
  };

  useEffect(() => {
    let gone = false;
    let again: ReturnType<typeof setTimeout>;
    let missed = 0;
    async function open() {
      try {
        const view = await call<{ address: string; until: number }>('POST', '/v1/me/browser/view');
        if (gone) return;
        const socket = new WebSocket(view.address);
        socket.binaryType = 'arraybuffer';
        const before = line.current;
        line.current = socket;
        socket.onopen = () => {
          missed = 0;
          before?.close();
          if (holds.current) send({ a: 'take', ...room() });
          // The link ends: another takes over a little before, without a break.
          again = setTimeout(() => void open(), Math.max(10_000, view.until - Date.now() - 20_000));
        };
        socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
          if (typeof data === 'string') {
            const told = JSON.parse(data) as Live & { typing?: boolean };
            if (told.typing) return keys.current?.focus();
            now.current = told;
            return setLive(told);
          }
          void draw(data);
        };
        socket.onclose = () => {
          if (gone || line.current !== socket) return;
          clearTimeout(again);
          if (++missed > 4) return setError('lost');
          again = setTimeout(() => void open(), 500 * 2 ** missed);
        };
      } catch (e) {
        if (!gone) setError(failure(e));
      }
    }
    async function draw(data: ArrayBuffer) {
      const picture = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }));
      const canvas = screen.current;
      if (canvas && !gone) {
        if (canvas.width !== picture.width || canvas.height !== picture.height) {
          canvas.width = picture.width;
          canvas.height = picture.height;
        }
        canvas.getContext('2d')?.drawImage(picture, 0, 0);
        setSeen(true);
      }
      picture.close();
    }
    void open();
    return () => {
      gone = true;
      clearTimeout(again);
      line.current?.close();
    };
  }, []);

  useEffect(() => {
    const canvas = screen.current;
    const field = keys.current;
    if (!canvas || !field) return;
    const at = (e: MouseEvent) => {
      const box = canvas.getBoundingClientRect();
      const { w, h } = now.current ?? { w: 1280, h: 800 };
      return { x: ((e.clientX - box.left) / box.width) * w, y: ((e.clientY - box.top) / box.height) * h }; // prettier-ignore
    };
    let from: { x: number; y: number } | null = null;
    let moved = 0;
    let hover = 0;
    const down = (e: PointerEvent) => {
      if (!now.current?.mine) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      from = { x: e.clientX, y: e.clientY };
      moved = 0;
    };
    const move = (e: PointerEvent) => {
      if (!now.current?.mine) return;
      if (from && e.pointerType !== 'mouse') {
        const [dx, dy] = [from.x - e.clientX, from.y - e.clientY];
        moved += Math.abs(dx) + Math.abs(dy);
        from = { x: e.clientX, y: e.clientY };
        if (moved > 8) send({ a: 'wheel', ...at(e), dx, dy });
      } else if (Date.now() - hover > 60) {
        hover = Date.now();
        send({ a: 'move', ...at(e) });
      }
    };
    const up = (e: PointerEvent) => {
      if (!from) return;
      from = null;
      if (moved > 8) return;
      send({ a: 'tap', ...at(e) });
      if (e.pointerType === 'mouse') field.focus();
    };
    const wheel = (e: WheelEvent) => {
      if (!now.current?.mine) return;
      e.preventDefault();
      send({ a: 'wheel', ...at(e), dx: e.deltaX, dy: e.deltaY });
    };
    const typed = () => {
      if (field.value) send({ a: 'text', text: field.value });
      field.value = '';
    };
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.isComposing || !KEYS.test(e.key)) return;
      e.preventDefault();
      // It belongs to the page over there, not to the window here.
      e.stopPropagation();
      send({ a: 'key', key: e.key });
    };
    let sized: ReturnType<typeof setTimeout>;
    const size = new ResizeObserver(() => {
      clearTimeout(sized);
      // A phone's keyboard takes half the screen: the page is not made over for it.
      sized = setTimeout(() => {
        if (now.current?.mine && document.activeElement !== field) send({ a: 'size', ...room() });
      }, 250);
    });
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    field.addEventListener('input', typed);
    field.addEventListener('keydown', key);
    size.observe(canvas.parentElement!);
    return () => {
      clearTimeout(sized);
      size.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('wheel', wheel);
      field.removeEventListener('input', typed);
      field.removeEventListener('keydown', key);
    };
  }, []);

  return {
    live,
    seen,
    error,
    async take() {
      await call('POST', '/v1/me/browser/hand', { who: 'person' });
      holds.current = true;
      send({ a: 'take', ...room() });
    },
    async give() {
      await call('POST', '/v1/me/browser/hand', { who: 'trame' });
      holds.current = false;
    },
    back: () => send({ a: 'back' }),
  };
}
