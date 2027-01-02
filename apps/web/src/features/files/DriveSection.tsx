import { useEffect, useState } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { DriveStatus } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { connectDrive } from './FilesView.tsx';
import { Sure } from '@/shared/ui/Sure.tsx';
import * as m from '@/paraglide/messages.js';

/** Where the person's originals go: their own Drive, connected once (spec 008). */
export function DriveSection({
  drive,
  onGone,
}: Readonly<{ drive: DriveStatus; onGone: () => void }>) {
  const { toast } = useConsole();
  const { connected } = drive;
  const [sure, setSure] = useState(false);
  const [folder, setFolder] = useState<string | null>();
  const linked = connected && drive.store === 'drive';
  useEffect(() => {
    if (linked)
      void call<{ url: string | null }>('GET', '/v1/me/drive/folder').then(
        (r) => setFolder(r.url),
        () => undefined,
      );
  }, [linked]);
  async function disconnect() {
    setSure(false);
    try {
      await call('DELETE', '/v1/me/drive');
      onGone();
      toast(m.drive_disconnected());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  return (
    <div className="crow">
      <span className="lg">
        <Icon name={BRANDS.drive!.icon} />
      </span>
      <div className="body">
        <div className="ttl">
          <b>{BRANDS.drive!.name}</b>
          {drive.store === 'drive' && connected ? (
            <span className="state ok">
              <i />
              {m.drive_state_ok()}
            </span>
          ) : null}
        </div>
        {drive.store === 'local' ? (
          <p>{m.drive_local()}</p>
        ) : drive.store === 'none' ? (
          <p>{m.files_drive_unavailable()}</p>
        ) : connected ? (
          <>
            <p>
              {m.drive_connected_as()} <b>{drive.email}</b>
            </p>
            <p>{m.drive_scope()}</p>
            {folder === undefined ? null : folder ? (
              <a className="btn sm cal-more" href={folder} target="_blank" rel="noreferrer">
                <Icon name={BRANDS.drive!.icon} />
                {m.drive_open_folder()}
              </a>
            ) : (
              <p>{m.drive_no_folder()}</p>
            )}
          </>
        ) : (
          <>
            <p>{m.drive_lead()}</p>
            <p>{m.drive_scope()}</p>
          </>
        )}
      </div>
      {drive.store === 'drive' ? (
        <div className="crow-acts">
          {connected ? (
            <button className="btn sm ghost" type="button" onClick={() => setSure(true)}>
              {m.drive_disconnect()}
            </button>
          ) : (
            <button
              className="btn sm pri"
              type="button"
              onClick={() =>
                void connectDrive().catch((e: unknown) => toast(failure(e), { refused: true }))
              }
            >
              {m.service_connect()}
            </button>
          )}
        </div>
      ) : null}
      {sure ? (
        <Sure
          title={m.drive_sure()}
          stops={[m.drive_stops_new(), m.drive_stops_read(), m.drive_stops_copy()]}
          stays={[m.drive_stays_files(), m.drive_stays_cards(), m.drive_stays_calendar()]}
          action={m.drive_disconnect()}
          onYes={disconnect}
          onClose={() => setSure(false)}
        />
      ) : null}
    </div>
  );
}
