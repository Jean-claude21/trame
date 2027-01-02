import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { rootOf, type Space } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { siteOf } from '@/shared/words/links.ts';
import * as m from '@/paraglide/messages.js';

/** What a web address shows before it is opened (spec 087): read by the server, once. */
export interface Preview {
  address: string;
  title: string;
  description: string;
  site: string;
  picture: string | null;
}

const BATCH = 12;
/** What was read on this page, by space and address; null when it gave nothing. */
const known = new Map<string, Preview | null>();
const waiting = new Map<string, Set<string>>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const keyOf = (root: string, address: string) => `${root} ${address}`;
let running = false;

async function read(root: string, addresses: string[], again = false) {
  const found = await call<{ previews: Preview[] }>('POST', `${root}/previews`, {
    addresses,
    again,
  }).catch(() => ({ previews: [] }));
  for (const address of addresses)
    known.set(keyOf(root, address), found.previews.find((p) => p.address === address) ?? null);
  tell();
}
/** Asked a few at a time, one request after the other: a long gallery never floods a site. */
async function drain() {
  if (running) return;
  running = true;
  // Those asked in the same moment go together.
  await new Promise((r) => setTimeout(r, 60));
  for (;;) {
    const next = [...waiting].find(([, set]) => set.size);
    if (!next) break;
    const [root, set] = next;
    const some = [...set].slice(0, BATCH);
    some.forEach((a) => set.delete(a));
    await read(root, some);
  }
  running = false;
}
function ask(root: string, address: string) {
  if (known.has(keyOf(root, address))) return;
  const set = waiting.get(root) ?? new Set();
  waiting.set(root, set.add(address));
  void drain();
}

/** The preview of an address, once read; undefined until then. */
function usePreview(address: string, wanted: boolean): Preview | null | undefined {
  const root = rootOf(useConsole().space);
  const seen = useSyncExternalStore(
    useCallback((l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    }, []),
    () => known.get(keyOf(root, address)),
    () => undefined,
  );
  useEffect(() => {
    if (wanted) ask(root, address);
  }, [root, address, wanted]);
  return seen;
}

/** The title of a page, for an entry that has no name yet. */
export async function titleOfPage(space: Space, address: string): Promise<string> {
  const root = rootOf(space);
  if (!known.has(keyOf(root, address))) await read(root, [address]);
  return known.get(keyOf(root, address))?.title ?? '';
}

function PreviewImage({ preview, onFail }: Readonly<{ preview: Preview; onFail: () => void }>) {
  const { space } = useConsole();
  return (
    <img
      src={`${rootOf(space)}/previews/${preview.picture}/picture`}
      alt=""
      loading="lazy"
      onError={onFail}
    />
  );
}

/** The picture of a linked page, read when it comes near the screen; without one, its site. */
export function LinkPicture({
  address,
  quiet = false,
}: Readonly<{ address: string; quiet?: boolean }>) {
  const at = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [address]);
  useEffect(() => {
    if (!at.current || near) return;
    const watch = new IntersectionObserver(
      (e) => e.some((x) => x.isIntersecting) && setNear(true),
      {
        rootMargin: '300px',
      },
    );
    watch.observe(at.current);
    return () => watch.disconnect();
  }, [near]);
  const preview = usePreview(address, near);
  if (preview?.picture && !failed)
    return <PreviewImage preview={preview} onFail={() => setFailed(true)} />;
  return (
    <span ref={at} className="lkp-site">
      {quiet ? null : (
        <>
          <Icon name="i-globe" />
          <span>{siteOf(address)?.name ?? address}</span>
        </>
      )}
    </span>
  );
}

/** In a sheet: the page behind an address, to open; read again when asked. */
export function LinkCard({ address }: Readonly<{ address: string }>) {
  const { space } = useConsole();
  const preview = usePreview(address, true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const site = siteOf(address);
  if (!site || !preview || !(preview.title || preview.picture)) return null;
  return (
    <span className="lkp">
      <a href={site.href} target="_blank" rel="noopener noreferrer">
        {preview.picture && !failed ? (
          <PreviewImage preview={preview} onFail={() => setFailed(true)} />
        ) : null}
        <span className="lkp-w">
          <b>{preview.title || site.name}</b>
          {preview.description ? <span>{preview.description}</span> : null}
        </span>
      </a>
      {space.shared ? null : (
        <button
          className="iconbtn"
          type="button"
          disabled={busy}
          aria-label={m.preview_again()}
          title={m.preview_again()}
          onClick={() => {
            setBusy(true);
            setFailed(false);
            void read(rootOf(space), [address], true).finally(() => setBusy(false));
          }}
        >
          <Icon name="i-refresh" />
        </button>
      )}
    </span>
  );
}
