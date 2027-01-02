import { useId, useState, type ReactNode } from 'react';
import { Icon } from '@trame/design';

const keyOf = (name: string) => `trame:fold:${name}`;
/** Kept on this device; one that keeps nothing starts as proposed each time. */
function choiceOf(name: string): boolean | null {
  try {
    const kept = localStorage.getItem(keyOf(name));
    return kept === null ? null : kept === '1';
  } catch {
    return null;
  }
}

/**
 * A block that folds under its title and keeps its count (spec 134). Shown once its content is read, so
 * never before the browser is there. `always` stays in sight when folded, such as what is in trouble.
 */
export function Folding({
  name,
  title,
  count,
  folded = false,
  open: forced = false,
  always,
  beside,
  children,
}: Readonly<{
  /** What the choice is kept under. */
  name: string;
  title: string;
  count?: number | undefined;
  /** How it starts until the person chooses. */
  folded?: boolean;
  /** Open whatever was chosen: a search looks into it. */
  open?: boolean;
  always?: ReactNode;
  beside?: ReactNode;
  children: ReactNode;
}>) {
  const id = useId();
  const [chosen, setChosen] = useState(() => choiceOf(name));
  const open = forced || (chosen ?? !folded);
  return (
    <section className="folding" aria-labelledby={id}>
      <div className="sec-h">
        <h3>
          <button
            id={id}
            type="button"
            aria-expanded={open}
            disabled={forced}
            onClick={() => {
              setChosen(!open);
              try {
                localStorage.setItem(keyOf(name), open ? '0' : '1');
              } catch {
                // This device keeps nothing: the choice lasts as long as the page.
              }
            }}
          >
            <Icon name="i-chev" />
            {title}
            {count === undefined ? null : <span className="n">{count}</span>}
          </button>
        </h3>
        <div className="sp" />
        {beside}
      </div>
      {open ? children : always}
    </section>
  );
}
