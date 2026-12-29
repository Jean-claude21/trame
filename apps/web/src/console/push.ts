import { useCallback, useEffect, useState } from 'react';
import { call } from './api.ts';
import { outbox } from './outbox.ts';

/** A phone or computer that receives the person's reminders (features/devices). */
export interface Device {
  id: string;
  label: string;
  endpoint: string;
  createdAt: string;
  lastSentAt: string | null;
}

/**
 * This browser: receiving (`on`), ready to (`off`), or what stands in the way. `install`: iPhone and
 * iPad notify only from the home screen. `absent`: this installation of Trame cannot send.
 */
export type Here = 'checking' | 'on' | 'off' | 'denied' | 'install' | 'unsupported' | 'absent';

/** « Chrome · Android »: enough to tell one's devices apart. */
export function deviceLabel(agent: string, touchPoints = 0): string {
  const first = (pairs: [RegExp, string][], other: string) =>
    pairs.find(([sign]) => sign.test(agent))?.[1] ?? other;
  const browser = first(
    [
      [/Edg/, 'Edge'],
      [/OPR|Opera/, 'Opera'],
      [/SamsungBrowser/, 'Samsung Internet'],
      [/Firefox|FxiOS/, 'Firefox'],
      [/Chrome|CriOS/, 'Chrome'],
      [/Safari/, 'Safari'],
    ],
    'Web',
  );
  const system = first(
    [
      [/iPhone/, 'iPhone'],
      [/iPad/, 'iPad'],
      [/Android/, 'Android'],
      [/Windows/, 'Windows'],
      // An iPad says it is a Mac; only it has a touch screen.
      [/Macintosh/, touchPoints > 1 ? 'iPad' : 'Mac'],
      [/CrOS/, 'ChromeOS'],
      [/Linux/, 'Linux'],
    ],
    '',
  );
  return system ? `${browser} · ${system}` : browser;
}

/** The sending key as the browser wants it. */
const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const myLabel = () => deviceLabel(navigator.userAgent, navigator.maxTouchPoints);

/** What this browser gave Trame, or null: asked without installing anything. */
async function subscriptionHere(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const worker = await navigator.serviceWorker.getRegistration('/');
  return (await worker?.pushManager?.getSubscription()) ?? null;
}

async function look(publicKey: string | null, devices: Device[]): Promise<Here> {
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window))
    return /iPhone$|iPad$/.test(myLabel()) ? 'install' : 'unsupported';
  if (!publicKey) return 'absent';
  if (Notification.permission === 'denied') return 'denied';
  const mine = await subscriptionHere();
  return mine && devices.some((d) => d.endpoint === mine.endpoint) ? 'on' : 'off';
}

/** Before signing out: whoever uses this browser next must not read this person's reminders. */
export async function silenceHere(): Promise<void> {
  await outbox()
    .then((box) => box.leave())
    .catch(() => undefined);
  await (await subscriptionHere().catch(() => null))?.unsubscribe().catch(() => false);
}

/** The person's devices, and this one among them. */
export function useDevices() {
  const [here, setHere] = useState<Here>('checking');
  const [mine, setMine] = useState<string | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [publicKey, setPublicKey] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const seen = await call<{ publicKey: string | null; devices: Device[] }>('GET', '/v1/devices');
    setDevices(seen.devices);
    setPublicKey(seen.publicKey);
    setMine((await subscriptionHere().catch(() => null))?.endpoint ?? null);
    setHere(await look(seen.publicKey, seen.devices));
  }, []);
  useEffect(() => {
    refresh().catch(() => setHere('absent'));
  }, [refresh]);

  /** Asks, then registers this browser. False when the person or the browser said no. */
  async function turnOn(): Promise<boolean> {
    if (!publicKey) return false;
    if ((await Notification.requestPermission()) !== 'granted') {
      await refresh();
      return false;
    }
    await navigator.serviceWorker.register('/sw.js');
    const worker = await navigator.serviceWorker.ready;
    // One left by another account or another key would be refused later: always a new one.
    await (await worker.pushManager.getSubscription())?.unsubscribe();
    const given = await worker.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
      .catch(() => null);
    const keys = given?.toJSON().keys;
    if (!given || !keys) return false;
    await call('POST', '/v1/devices', {
      endpoint: given.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      label: myLabel(),
    });
    await refresh();
    return true;
  }
  async function remove(device: Device) {
    if (device.endpoint === mine) await silenceHere();
    await call('DELETE', `/v1/devices/${device.id}`);
    await refresh();
  }
  const attempt = async (device: Device) => {
    const { state } = await call<{ state: 'sent' | 'no_device' | 'failed' }>(
      'POST',
      `/v1/devices/${device.id}/try`,
    );
    await refresh();
    return state;
  };
  return { here, mine, devices, turnOn, remove, attempt };
}
