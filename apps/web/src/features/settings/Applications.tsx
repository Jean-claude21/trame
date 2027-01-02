import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { myLabel } from '@/shared/data/push.ts';
import * as m from '@/paraglide/messages.js';

/** The browser's own offer to install, kept until the person wants it. */
interface InstallOffer extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
type Way = 'checking' | 'installed' | 'offer' | 'apple' | 'menu';

let offer: InstallOffer | null = null;
if (typeof window !== 'undefined')
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallOffer;
    window.dispatchEvent(new Event('trame:install'));
  });

/** Settings › Account › Applications: this device's own, and Windows' (spec 077). */
export function Applications() {
  const [way, setWay] = useState<Way>('checking');
  useEffect(() => {
    const look = () =>
      setWay(
        matchMedia('(display-mode: standalone)').matches ||
          ('standalone' in navigator && navigator.standalone === true)
          ? 'installed'
          : offer
            ? 'offer'
            : /iPhone$|iPad$/.test(myLabel())
              ? 'apple'
              : 'menu',
      );
    look();
    window.addEventListener('trame:install', look);
    window.addEventListener('appinstalled', look);
    if (location.hash === '#apps') document.getElementById('apps')?.scrollIntoView();
    return () => {
      window.removeEventListener('trame:install', look);
      window.removeEventListener('appinstalled', look);
    };
  }, []);
  async function install() {
    if (!offer) return;
    const { outcome } = await offer.prompt();
    // An offer serves once.
    offer = null;
    setWay(outcome === 'accepted' ? 'installed' : 'menu');
  }
  return (
    <>
      <div className="sec-h" id="apps">
        <h3>{m.apps_title()}</h3>
      </div>
      <div className="srows">
        <div className="srow app-row">
          <Icon name="i-phone" />
          <div className="body">
            <b>{m.apps_here()}</b>
            {way === 'apple' ? (
              <ol>
                <li>{m.apps_apple_1()}</li>
                <li>{m.apps_apple_2()}</li>
                <li>{m.apps_apple_3()}</li>
              </ol>
            ) : (
              <small>
                {way === 'installed'
                  ? m.apps_installed()
                  : way === 'menu'
                    ? m.apps_menu()
                    : m.apps_offer()}
              </small>
            )}
            <small>{way === 'apple' ? m.apps_share_apple() : m.apps_share()}</small>
          </div>
          {way === 'offer' ? (
            <button className="btn sm pri" type="button" onClick={() => void install()}>
              {m.apps_install()}
            </button>
          ) : null}
        </div>
        <div className="srow app-row">
          <Icon name="l-windows" />
          <div className="body">
            <b>{m.apps_windows()}</b>
            <small>{m.apps_windows_lead()}</small>
            <small>{m.apps_windows_warn()}</small>
          </div>
          <a className="btn sm" href="/download/windows">
            {m.apps_download()}
          </a>
        </div>
      </div>
    </>
  );
}
