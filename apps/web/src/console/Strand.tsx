import { useEffect, useRef } from 'react';

/**
 * The thread (validated mockup): three strands, flat at rest, moved by whoever speaks. `level` is read
 * at each frame, from 0 to 1, so a real voice moves it without drawing the screen again.
 */
export function Strand({
  who,
  level,
}: Readonly<{ who: 'person' | 'trame' | null; level?: (() => number) | undefined }>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ who, level });
  now.current = { who, level };
  useEffect(() => {
    const c = canvas.current!;
    const x = c.getContext('2d')!;
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let frame = 0;
    let amp = 0;
    const draw = (t: number) => {
      const { who: speaks, level: read } = now.current;
      const ratio = devicePixelRatio || 1;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== Math.round(w * ratio)) c.width = Math.round(w * ratio);
      if (c.height !== Math.round(h * ratio)) c.height = Math.round(h * ratio);
      x.setTransform(ratio, 0, 0, ratio, 0, 0);
      x.clearRect(0, 0, w, h);
      const wanted = speaks ? (read ? 0.7 + 15 * Math.min(1, read()) : 8) : 0.7;
      amp += (wanted - amp) * (read ? 0.22 : 0.08);
      const style = getComputedStyle(c);
      x.strokeStyle = style.getPropertyValue(speaks === 'person' ? '--orange' : '--acc-ink');
      for (let k = 0; k < 3; k++) {
        x.beginPath();
        for (let i = 0; i <= w; i += 3) {
          const edge = Math.sin((Math.PI * i) / w) ** 1.5;
          const y =
            h / 2 +
            (k - 1) * 3.2 +
            edge *
              amp *
              Math.sin(i * (0.045 + k * 0.018) + (calm ? 0 : t / (260 - k * 50)) + k * 2) *
              (1 - 0.22 * k);
          if (i) x.lineTo(i, y);
          else x.moveTo(i, y);
        }
        x.globalAlpha = k === 1 ? 1 : 0.45;
        x.lineWidth = k === 1 ? 1.8 : 1.2;
        x.stroke();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={canvas} className="strand" aria-hidden="true" />;
}
