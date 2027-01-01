import type { CSSProperties } from 'react';
import { SPRITE_SYMBOLS, type IconName } from './sprite.ts';
import { TOPIC_SYMBOLS } from './topics.ts';

/** Mounted once at the top of the page: every <Icon> points into it. */
export function IconSprite() {
  return (
    <svg
      width="0"
      height="0"
      // Drawn like the icons that use it, so that a saved picture keeps their lines.
      className="ico"
      style={{ position: 'absolute', width: 0, height: 0 }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: SPRITE_SYMBOLS + TOPIC_SYMBOLS }}
    />
  );
}

/** An icon of the mockup. `className` defaults to the mockup's `ico` (16 px, 1.6 stroke). */
export function Icon({
  name,
  className = 'ico',
  style,
}: {
  name: IconName | `t-${string}`;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg className={className} style={style} aria-hidden="true">
      <use href={`#${name}`} />
    </svg>
  );
}
