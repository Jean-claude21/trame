import { useCallback, useEffect, useState } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { errorText } from '@/account/errors.ts';
import * as m from '@/paraglide/messages.js';
import { call } from '@/shared/data/api.ts';
import { canApply } from '@/shared/data/shapes.ts';
import { Clashes } from './Clashes.tsx';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { FollowForm } from './FollowForm.tsx';
import type { Clash, Follow } from './follows.ts';
import { Folding } from '@/shared/ui/Folding.tsx';
import { Sames } from './Sames.tsx';
import { SourceLinks } from './SourceLinks.tsx';
import { formatWhen } from '@/shared/words/format.ts';

const way = (f: Follow) =>
  f.way === 'copy'
    ? m.follows_once()
    : f.way === 'reference'
      ? m.follows_marks()
      : f.sends
        ? m.follows_sends_on()
        : m.follows_sends_off({ tool: f.toolName });

/** The lists that go with a place of another tool, and the way to link one (spec 110). */
export function FollowsSection() {
  const { space, spaces, structure, toast, refresh, revision } = useConsole();
  const [follows, setFollows] = useState<Follow[] | null>(null);
  const [clashes, setClashes] = useState<Clash[]>([]);
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const [stopping, setStopping] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const { follows: all } = await call<{ follows: Follow[] }>('GET', '/v1/me/follows');
      setFollows(all);
      setVersion((v) => v + 1);
      setClashes(
        all.some((f) => f.toSettle)
          ? (await call<{ clashes: Clash[] }>('GET', '/v1/me/follows/clashes')).clashes
          : [],
      );
    } catch {
      setFollows((was) => was ?? []);
    }
  }, []);
  useEffect(() => void load(), [load, revision]);

  async function act(id: string, run: () => Promise<string | null>) {
    setBusy(id);
    try {
      const words = await run();
      if (words) toast(words);
      await refresh();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(null);
      await load();
    }
  }
  const stop = (f: Follow, copies: 'keep' | 'trash') =>
    act(f.id, async () => {
      const end = await call<{ trashed: number; kept: number }>(
        'DELETE',
        `/v1/me/follows/${f.id}`,
        {
          copies,
        },
      );
      setStopping(null);
      return m.follows_stopped({ kept: end.kept, trashed: end.trashed });
    });
  if (!follows) return null;
  const nameOf = (f: Follow) =>
    structure.types.find((t) => t.id === f.typeId)?.name ??
    m.sync_elsewhere({ space: spaces.find((s) => s.id === f.spaceId)?.name ?? '…' });

  // What waits for the person's word stays in sight, folded or not.
  const asks = (
    <>
      <Clashes clashes={clashes} titled onSettled={() => void load()} />
      {follows.some((f) => f.toSay) ? <Sames key={version} onSaid={() => void load()} /> : null}
    </>
  );

  return (
    <div className="follows">
      <Folding
        name="follows"
        title={m.follows_title()}
        count={follows.length || undefined}
        open={adding}
        always={asks}
        beside={
          canApply(space.role) && !adding ? (
            <button className="btn sm" type="button" onClick={() => setAdding(true)}>
              <Icon name="i-plus" />
              {m.follows_add()}
            </button>
          ) : null
        }
      >
        <SourceLinks />
        {asks}
        {adding ? (
          <FollowForm
            onDone={async (made) => {
              setAdding(false);
              if (!made) return;
              await refresh();
              await load();
            }}
          />
        ) : null}
        {follows.length ? (
          <div className="blk">
            {follows.map((f) => (
              <div className="crow" key={f.id}>
                <span className="lg">
                  <Icon name={BRANDS[f.tool]?.icon ?? 'i-plug'} />
                </span>
                <div className="body">
                  <div className="ttl">
                    <b>{nameOf(f)}</b>
                  </div>
                  <p>
                    {f.toolName}, {f.placeName} · {way(f)}
                  </p>
                  {f.problem ? (
                    <p className="err" role="status">
                      {errorText(f.problem)}{' '}
                      {f.problemAt ? m.follows_since({ time: formatWhen(f.problemAt) }) : null}
                    </p>
                  ) : f.lastAt && f.way !== 'copy' ? (
                    <p>{m.follows_last({ time: formatWhen(f.lastAt) })}</p>
                  ) : null}
                  {stopping === f.id ? (
                    <div
                      className="stopping"
                      role="group"
                      aria-label={m.follows_stop_sure({ name: nameOf(f) })}
                    >
                      <b>{m.follows_stop_sure({ name: nameOf(f) })}</b>
                      <p>
                        {m.follows_stop_stops({ tool: f.toolName })}{' '}
                        {m.follows_stop_stays({ tool: f.toolName })} {m.follows_stop_trash_hint()}
                      </p>
                      <div className="acts">
                        <button
                          className="btn sm pri"
                          type="button"
                          disabled={busy === f.id}
                          onClick={() => void stop(f, 'keep')}
                        >
                          {m.follows_stop_keep()}
                        </button>
                        <button
                          className="btn sm"
                          type="button"
                          disabled={busy === f.id}
                          onClick={() => void stop(f, 'trash')}
                        >
                          {m.follows_stop_trash()}
                        </button>
                        <button
                          className="btn sm ghost"
                          type="button"
                          onClick={() => setStopping(null)}
                        >
                          {m.cancel()}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
                {stopping === f.id ? null : (
                  <div className="crow-acts">
                    {f.way === 'copy' ? null : (
                      <button
                        className="btn sm"
                        type="button"
                        disabled={busy === f.id}
                        onClick={() =>
                          void act(f.id, async () => {
                            await call('POST', `/v1/me/follows/${f.id}/run`);
                            return null;
                          })
                        }
                      >
                        {busy === f.id ? m.sync_starting() : m.follows_now()}
                      </button>
                    )}
                    <button
                      className="btn sm ghost"
                      type="button"
                      onClick={() => setStopping(f.id)}
                    >
                      {m.follows_stop()}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : adding ? null : (
          <p className="muted">{m.follows_lead()}</p>
        )}
      </Folding>
    </div>
  );
}
