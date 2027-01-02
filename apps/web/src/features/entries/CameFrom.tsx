import { BRANDS, Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import type { useOrigin } from '@/features/follows/index.ts';
import * as m from '@/paraglide/messages.js';

type Origin = NonNullable<ReturnType<typeof useOrigin>[0]>['origins'][number];

/** What tells an entry (spec 140): the tool that brought it, the receipt that details it. */
export function CameFrom({
  id,
  origins,
  receipt,
  writes,
  onApart,
}: Readonly<{
  id: string;
  origins: Origin[];
  /** Its parts are known. */
  receipt: boolean;
  writes: boolean;
  onApart: () => void;
}>) {
  const { toast, refresh } = useConsole();
  if (!origins.length) return null;
  return (
    <section className="proofs">
      <h3>{m.came_title()}</h3>
      {origins.map((o) => (
        <p className="came" key={`${o.tool} ${o.place}`}>
          <Icon name={BRANDS[o.tool]?.icon ?? 'i-plug'} />
          <span>
            {o.gone
              ? m.origin_gone({ tool: o.name })
              : m.origin_from({ tool: o.name, place: o.place })}
          </span>
          {o.link && !o.gone ? (
            <a className="lk" href={o.link} target="_blank" rel="noreferrer">
              {m.origin_open()}
            </a>
          ) : null}
          {o.joined && writes ? (
            <button
              className="lk"
              type="button"
              onClick={() =>
                void call('POST', `/v1/me/follows/${o.follow}/part/${id}`).then(
                  () => {
                    toast(m.same_parted());
                    onApart();
                    return refresh();
                  },
                  (e: unknown) => toast(failure(e), { refused: true }),
                )
              }
            >
              {m.same_part()}
            </button>
          ) : null}
        </p>
      ))}
      {receipt ? (
        <p className="came">
          <Icon name="i-photo" />
          <span>{m.came_receipt()}</span>
        </p>
      ) : null}
    </section>
  );
}
