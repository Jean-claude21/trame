import { useRef, useState } from 'react';
import type { Mood } from '@trame/design';
import { c, clamp, ease, mix, scrolled, useScroll, useStill } from './motion.ts';
import { Bird, Tick } from './parts.tsx';
import type { LandingTexts } from './texts.ts';

/** Where each sentence lies before it is filed: left %, top %, tilt. Wide screens, then phones. */
const WIDE = [[4, 12, -5], [73, 11, 4], [38, 10, -2], [77, 29, -4], [2, 33, 3], [73, 72, 5], [5, 74, -3], [36, 82, 3], [79, 50, 2], [3, 54, 5], [68, 90, -3], [8, 91, 2]]; // prettier-ignore
const NARROW = [[3, 11, -4], [51, 10, 3], [6, 19, 3], [51, 18.5, -3], [2, 27, -3], [52, 27, 4], [3, 62, 4], [51, 61, -3], [52, 70, 3], [5, 71, -4], [50, 79.5, -3], [2, 80, 3]]; // prettier-ignore

/** Scattered sentences, filed by the scroll: each flies to its app, one thread through them all. */
export function Sort({ t }: Readonly<{ t: LandingTexts }>) {
  const still = useStill();
  const section = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const lost = useRef<HTMLHeadingElement>(null);
  const after = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const bird = useRef<HTMLDivElement>(null);
  const at = useRef<{ x: number; y: number } | null>(null);
  const [mood, setMood] = useState<Mood>('joy');
  const places = t.scatter.map(([app], i) => ({
    app: Number(app),
    row: t.scatter.slice(0, i).filter(([other]) => other === app).length,
  }));

  useScroll(section, still, () => {
    const pinned = pin.current;
    if (!section.current || !pinned || !lost.current || !after.current || !bird.current) return;
    const W = pinned.clientWidth;
    const H = pinned.clientHeight;
    const small = W < 700;
    const p = still ? 1 : scrolled(section.current);
    const pad = small ? 20 : Math.max(24, (W - 1280) / 2);
    const n = small ? 2 : 4;
    const gap = small ? 10 : 22;
    const width = (W - pad * 2 - gap * (n - 1)) / n;
    const words = [...lost.current.querySelectorAll<HTMLElement>('[data-word]')];
    words.forEach((w, i) => {
      w.style.opacity = `${0.55 + 0.45 * clamp((p / 0.2) * words.length - i)}`;
    });
    lost.current.querySelector<HTMLElement>('[data-sub]')!.style.opacity =
      `${clamp((p - 0.2) / 0.06)}`;
    const out = 1 - clamp((p - 0.36) / 0.08);
    lost.current.style.opacity = `${out}`;
    lost.current.style.visibility = out ? '' : 'hidden';
    after.current.style.opacity = `${clamp((p - 0.5) / 0.1)}`;

    const top =
      after.current.offsetTop + after.current.offsetHeight + (small ? 24 : Math.max(40, H * 0.07));
    const chipH = small
      ? clamp((H - top - 190) / 6 - 6, 38, 58)
      : clamp((H - top - 210) / 3 - 12, 52, 92);
    const rowH = chipH + (small ? 6 : 12);
    const colH = (small ? 32 : 46) + rowH * 3 + (small ? 16 : 0);
    const left = (i: number) => pad + (i % n) * (width + gap);
    const topOf = (i: number) => top + Math.floor(i / n) * colH;
    pinned.querySelectorAll<HTMLElement>('[data-col]').forEach((col, i) => {
      col.style.transform = `translate(${left(i)}px,${topOf(i)}px)`;
      col.style.opacity = `${clamp((p - 0.45) / 0.1)}`;
    });
    const chips = [...pinned.querySelectorAll<HTMLElement>('[data-chip]')].map((chip, i) => {
      const { app, row } = places[i]!;
      const q = ease(clamp((p - 0.36 - i * 0.022) / 0.24));
      const [sx, sy, tilt] = (small ? NARROW : WIDE)[i] as [number, number, number];
      const w0 = small ? W * 0.45 : 268;
      const h0 = small ? 40 : 56;
      const x0 = Math.min((sx / 100) * W, W - w0 - (small ? 8 : 16));
      const y0 = (sy / 100) * (H - h0) + (1 - q) * (0.5 - p) * ((i % 3) - 1) * 60;
      const x = mix(x0, left(app), q);
      const y =
        mix(y0, topOf(app) + (small ? 28 : 40) + row * rowH, q) - Math.sin(q * Math.PI) * 46;
      const w = mix(w0, width, q);
      const h = mix(h0, chipH, q);
      chip.style.cssText = `width:${w}px;height:${h}px;transform:translate(${x}px,${y}px) rotate(${tilt * (1 - q)}deg)`;
      (chip.children[0] as HTMLElement).style.opacity = `${1 - clamp((q - 0.5) / 0.2)}`;
      (chip.children[1] as HTMLElement).style.opacity = `${clamp((q - 0.7) / 0.25)}`;
      return { app, row, q, x: x + w / 2, y: y + h / 2 };
    });
    const order = [...chips].sort((a, b) => a.app - b.app || a.row - b.row);
    path.current?.setAttribute(
      'd',
      order
        .map((chip, i) => {
          if (!i) return `M${chip.x} ${chip.y}`;
          const from = order[i - 1]!;
          const half = (chip.x - from.x) / 2;
          const bend = 90 * (1 - chip.q);
          return `C${from.x + half} ${from.y + bend} ${chip.x - half} ${chip.y - bend} ${chip.x} ${chip.y}`;
        })
        .join(' '),
    );
    if (path.current)
      path.current.style.opacity = `${mix(small && p < 0.36 ? 0.45 : 0.9, 0.4, clamp((p - 0.75) / 0.2))}`;

    const flight = clamp((p - 0.36) / 0.5);
    const size = small ? 92 : 156;
    const lead = chips[Math.min(chips.length - 1, Math.floor(flight * chips.length))]!;
    const landed = flight >= 1;
    const to = landed
      ? { x: W - pad - size, y: H - size - (small ? 6 : 24) }
      : { x: lead.x - size / 2, y: lead.y - size - 8 };
    const was = at.current ?? to;
    const now = still ? to : { x: mix(was.x, to.x, 0.12), y: mix(was.y, to.y, 0.12) };
    at.current = now;
    bird.current.style.cssText = `width:${size}px;transform:translate(${now.x}px,${now.y}px) rotate(${clamp((to.x - now.x) / 12, -14, 14)}deg);opacity:${clamp((p - 0.3) / 0.05)}`;
    setMood(landed ? 'speak' : 'joy');
  });

  return (
    <section className={c('sort field')} id="sort" ref={section}>
      <div className={c('pin')} ref={pin}>
        <svg aria-hidden="true">
          <path
            ref={path}
            fill="none"
            stroke="#f6b93b"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <h2 ref={lost}>
          {t.lost.split(' ').map((word, i) => (
            <span key={i} data-word="">
              {word}{' '}
            </span>
          ))}
          <span className={c('sub')} data-sub="">
            {t.lost_sub}
          </span>
        </h2>
        <div className={c('after')} ref={after}>
          <h3>{t.found}</h3>
          <p>{t.found_sub}</p>
        </div>
        <div>
          {t.apps.map((app, i) => (
            <div key={app} className={c('col')} data-col="">
              <i className={c('dot', `d${i}`)} />
              {app}
            </div>
          ))}
          {t.scatter.map(([, said, meta, clean]) => (
            <div key={said} className={c('chip')} data-chip="">
              <span className={c('a')}>{said}</span>
              <span className={c('b')} aria-hidden="true">
                {clean}
                <em>{meta}</em>
              </span>
            </div>
          ))}
        </div>
        <div className={c('bird')} ref={bird} aria-hidden="true">
          <Bird mood={mood} />
        </div>
      </div>
    </section>
  );
}

const MOODS: Record<string, Mood> = {
  parle: 'speak',
  ecoute: 'listen',
  pense: 'think',
  joie: 'joy',
};

/** The day: the scroll walks through the hours, the thread and the bird go along. */
export function Day({ t }: Readonly<{ t: LandingTexts }>) {
  const still = useStill();
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const bird = useRef<HTMLDivElement>(null);
  const wire = useRef<SVGPathElement>(null);
  const [on, setOn] = useState(0);

  useScroll(section, still, () => {
    if (still || !section.current || !track.current || !bird.current) return;
    const p = scrolled(section.current);
    const W = innerWidth;
    track.current.style.transform = `translateX(${-Math.max(0, track.current.scrollWidth - W + 24) * p}px)`;
    const pad = Math.max(24, (W - 1280) / 2);
    const size = bird.current.offsetWidth;
    const x = mix(pad, W - pad - size, p);
    let reached = 0;
    [...track.current.children].forEach((hour, i) => {
      if (hour.getBoundingClientRect().left <= x + size * 0.7) reached = i;
    });
    setOn(reached);
    bird.current.style.transform = `translateX(${x}px) rotate(${Math.sin(p * 60) * 3}deg)`;
    const end = ((x + size * 0.5) / W) * 1000;
    let d = 'M0 30';
    for (let i = 8; i <= end; i += 8)
      d += `L${i} ${(30 + Math.sin(i / 38 + p * 9) * 13 * clamp((end - i) / 120) * clamp(i / 60)).toFixed(1)}`;
    wire.current?.setAttribute('d', d);
  });

  return (
    <section className={c('day')} id="day" ref={section}>
      <div className={c('pin')}>
        <h2>{t.day_t}</h2>
        <div className={c('track')} ref={track}>
          {t.day.map(([hour, when, text, kept], i) => (
            <article key={hour} className={c('mo', (still || i <= on) && 'on')}>
              <time>{hour}</time>
              <b>{when}</b>
              <p>{text}</p>
              <small>
                <Tick />
                {kept}
              </small>
            </article>
          ))}
        </div>
        <div className={c('wire')} aria-hidden="true">
          <svg preserveAspectRatio="none" viewBox="0 0 1000 60">
            <path
              d="M0 30H1000"
              stroke="#cfcfca"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
            />
            <path
              ref={wire}
              fill="none"
              stroke="#f0ab1f"
              strokeWidth="4"
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className={c('bird')} ref={bird} aria-hidden="true">
          <Bird mood={MOODS[t.day[on]![4]!] ?? 'joy'} />
        </div>
      </div>
    </section>
  );
}
