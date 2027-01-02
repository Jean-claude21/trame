import type { ReactNode } from 'react';

const ROUND = 2 * Math.PI * 42;

/** Parts of one whole, end to end around a figure; what no part takes is what is left. */
export function PartRing({
  parts,
  label,
  children,
}: Readonly<{
  /** Shares of the whole, from 0 to 1, in order; `tone` names their colour. */
  parts: { share: number; tone: string }[];
  label: string;
  children: ReactNode;
}>) {
  const drawn = parts.map((part, i) => {
    const from = Math.min(
      1,
      parts.slice(0, i).reduce((sum, p) => sum + p.share, 0),
    );
    return { tone: part.tone, from, share: Math.min(part.share, 1 - from) };
  });
  return (
    <span className="ring parts" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ring-l" cx="50" cy="50" r="42" />
        {drawn.map((p) =>
          p.share > 0 ? (
            <circle
              key={p.tone}
              className={p.tone}
              cx="50"
              cy="50"
              r="42"
              strokeDasharray={`${p.share * ROUND} ${ROUND}`}
              strokeDashoffset={-p.from * ROUND}
            />
          ) : null,
        )}
      </svg>
      <span>{children}</span>
    </span>
  );
}
