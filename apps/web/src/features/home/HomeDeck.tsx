import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon, Mascot } from '@trame/design';
import { canApply, type Change, type Entry, type Field } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Decisions } from '@/features/frame/index.ts';
import { titleOf, typeById } from '@/shared/words/format.ts';
import { holderOfType, HolderLink } from '@/shared/words/holders.tsx';
import type { Same } from '@/features/follows/index.ts';
import type { ToolCall } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';

/** What waits for a yes, as a pile: the one on top is decided, and the next comes up (spec 118). */
export function HomeDeck({
  proposed,
  calls,
  sames,
}: Readonly<{ proposed: Change[]; calls: ToolCall[]; sames: Same[] }>) {
  const { space, viewer } = useConsole();
  const [passed, setPassed] = useState(0);
  const none = { calls: [] as ToolCall[], proposed: [] as Change[], sames: [] as Same[] };
  const all = [
    ...calls.map((c) => ({ ...none, id: c.id, calls: [c] })),
    ...sames.map((s) => ({ ...none, id: `${s.follow} ${s.item}`, sames: [s] })),
    ...proposed.map((c) => ({ ...none, id: c.id, proposed: [c] })),
  ];
  const top = all.length ? all[passed % all.length]! : null;
  return (
    <section id="waiting" className="deck">
      <div className="sec-h">
        <h3>{canApply(space.role) ? m.yes_waits() : m.yes_proposed()}</h3>
        {all.length ? <span className="cnt">{all.length}</span> : null}
        <span className="sp" />
        {all.length > 1 ? (
          <button className="btn sm ghost" type="button" onClick={() => setPassed(passed + 1)}>
            {m.home_deck_next()}
            <Icon name="i-chev" />
          </button>
        ) : null}
      </div>
      {top ? (
        <div className={`pile n${Math.min(all.length, 3)}`} aria-live="polite">
          <div className="pile-c" key={top.id}>
            <Decisions proposed={top.proposed} calls={top.calls} sames={top.sames} />
          </div>
        </div>
      ) : (
        <div className="calm">
          <Mascot kind={viewer.mascot} mood="rest" />
          <p>{m.home_nothing_waiting()}</p>
        </div>
      )}
    </section>
  );
}

/** What an AI read or deduced, and the quick notes still to sort. */
export function HomeChecks({
  checks,
  notes,
}: Readonly<{ checks: { entry: Entry; fields: Field[] }[]; notes: Entry[] }>) {
  const { space, structure } = useConsole();
  const [all, setAll] = useState(false);
  const capture = typeById(structure, space.captureTypeId);
  if (!checks.length && !notes.length) return null;
  return (
    <>
      <div className="sec-h">
        <h3>{m.home_to_check()}</h3>
        <span className="n">{checks.length + (notes.length ? 1 : 0)}</span>
      </div>
      <ul className="lines">
        {notes.length && capture ? (
          <li>
            <HolderLink space={space.id} holder={holderOfType(structure, capture)}>
              <Icon name="i-inbox" />
              <span className="body">
                <b>{m.home_capture({ count: notes.length, name: capture.name })}</b>
                <small>
                  {notes
                    .slice(0, 2)
                    .map((n) => `« ${titleOf(n)} »`)
                    .join(', ')}
                </small>
              </span>
              <Icon name="i-chev" />
            </HolderLink>
          </li>
        ) : null}
        {checks.slice(0, all ? undefined : 4).map(({ entry, fields }) => (
          <li key={entry.id}>
            <Link
              to="."
              search={(prev: Record<string, unknown>) => ({ ...prev, e: entry.id })}
              aria-label={`${m.home_check_open()} « ${titleOf(entry)} »`}
            >
              <Icon name="i-eye" />
              <span className="body">
                <b>{titleOf(entry)}</b>
                <small>
                  {typeById(structure, entry.typeId)?.name} ·{' '}
                  {m.home_check({ fields: fields.map((f) => f.label).join(', ') })}
                </small>
              </span>
              <Icon name="i-chev" />
            </Link>
          </li>
        ))}
      </ul>
      {!all && checks.length > 4 ? (
        <button className="btn sm ghost" type="button" onClick={() => setAll(true)}>
          {m.home_check_more({ count: checks.length - 4 })}
        </button>
      ) : null}
    </>
  );
}
