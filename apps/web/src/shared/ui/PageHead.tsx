import type { ReactNode } from 'react';

/** A page head (mockup `ph`). */

export function PageHead({
  title,
  sub,
  children,
}: Readonly<{ title: ReactNode; sub?: string; children?: ReactNode }>) {
  return (
    <div className="ph">
      <div className="ph-t">
        <h1>{title}</h1>
        {sub ? <p className="sub">{sub}</p> : null}
      </div>
      {children}
    </div>
  );
}
