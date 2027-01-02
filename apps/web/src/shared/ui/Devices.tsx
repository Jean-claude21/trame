import { useState } from 'react';
import { Icon } from '@trame/design';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { formatDate } from '@/shared/words/format.ts';
import { formatMoment } from '@/shared/words/routines.ts';
import type { Device, Here, useDevices } from '@/shared/data/push.ts';
import * as m from '@/paraglide/messages.js';

const BLOCKED: Partial<Record<Here, () => string>> = {
  denied: m.devices_denied,
  install: m.devices_install,
  unsupported: m.devices_unsupported,
  absent: m.devices_absent,
};

/** « Recevoir ici », or what to do first when this browser cannot (spec 038). */
export function ReceiveHere({ state }: Readonly<{ state: ReturnType<typeof useDevices> }>) {
  const { toast } = useConsole();
  const [busy, setBusy] = useState(false);
  const { here, turnOn } = state;
  if (here === 'checking' || here === 'on') return null;
  const blocked = BLOCKED[here];
  if (blocked) return <p className="muted dev-why">{blocked()}</p>;

  async function start() {
    setBusy(true);
    try {
      if (await turnOn()) toast(m.devices_on());
      else toast(m.devices_refused(), { refused: true });
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <button className="btn sm dev-on" type="button" disabled={busy} onClick={() => void start()}>
      <Icon name="i-bell" />
      {busy ? m.devices_turning_on() : m.devices_turn_on()}
    </button>
  );
}

/** Settings › Account › Devices: where the person's reminders arrive. */
export function Devices({ state }: Readonly<{ state: ReturnType<typeof useDevices> }>) {
  const { toast } = useConsole();
  const { devices, mine, remove, attempt, here } = state;
  const [busy, setBusy] = useState<string | null>(null);

  async function run(device: Device, act: () => Promise<string>) {
    setBusy(device.id);
    try {
      toast(await act());
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <div className="sec-h">
        <h3>{m.devices_title()}</h3>
        {devices.length ? <span className="n">{devices.length}</span> : null}
      </div>
      <p className="muted dev-lead">{m.devices_lead()}</p>
      <div className="srows">
        {devices.map((device) => (
          <div className="srow dev" key={device.id}>
            <div className="body">
              <b>
                {device.label}
                {device.endpoint === mine ? (
                  <span className="muted"> · {m.devices_this_one()}</span>
                ) : null}
              </b>
              <small>
                {device.lastSentAt
                  ? m.devices_last({ when: formatMoment(device.lastSentAt) })
                  : m.devices_since({ date: formatDate(device.createdAt.slice(0, 10)) })}
              </small>
            </div>
            <button
              className="btn sm"
              type="button"
              disabled={busy === device.id}
              onClick={() =>
                void run(device, async () => {
                  const sent = await attempt(device);
                  return sent === 'sent'
                    ? m.devices_tried()
                    : sent === 'no_device'
                      ? m.devices_gone()
                      : m.devices_failed();
                })
              }
            >
              {m.devices_try()}
            </button>
            <button
              className="btn sm ghost"
              type="button"
              disabled={busy === device.id}
              onClick={() =>
                void run(device, async () => {
                  await remove(device);
                  return m.devices_removed();
                })
              }
            >
              {m.devices_remove()}
            </button>
          </div>
        ))}
      </div>
      {here === 'on' ? null : <ReceiveHere state={state} />}
    </>
  );
}
