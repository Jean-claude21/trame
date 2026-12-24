import { createContext, useContext, useState, type ReactNode } from 'react';
import { PLACE, type Block } from '@trame/render';
import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';

type Fence = Extract<Block, { kind: 'code' }>;

/** How an answer draws what it places; elsewhere, nothing stands there. */
export const Placing = createContext<((id: string) => ReactNode) | null>(null);
function Placed({ text }: Readonly<Fence>) {
  return useContext(Placing)?.(text.trim()) ?? null;
}

/** Words kept exactly, with the way to take them. */
function Code({ text, lang }: Readonly<Fence>) {
  const [taken, setTaken] = useState(false);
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
        <code>{text}</code>
      </pre>
    </div>
  );
}

/** What draws a fence, by the language it names. An unknown one is shown as it is written. */
const FENCES: Record<string, (b: Readonly<Fence>) => ReactNode> = { [PLACE]: Placed };

export function fence(b: Fence): ReactNode {
  const Draw = Object.hasOwn(FENCES, b.lang) ? FENCES[b.lang]! : Code;
  return <Draw {...b} />;
}
