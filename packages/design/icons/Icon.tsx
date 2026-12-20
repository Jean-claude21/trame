import type { CSSProperties } from 'react';
import { SPRITE_SYMBOLS, type IconName } from './sprite.ts';

/** Mounted once at the top of the page: every <Icon> points into it. */
export function IconSprite() {
  return (
    <svg
      width="0"
      height="0"
      style={{ position: 'absolute' }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: SPRITE_SYMBOLS }}
    />
  );
}

/** An icon of the mockup. `className` defaults to the mockup's `ico` (16 px, 1.6 stroke). */
export function Icon({
  name,
  className = 'ico',
  style,
}: {
  name: IconName;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg className={className} style={style} aria-hidden="true">
      <use href={`#${name}`} />
    </svg>
  );
}
