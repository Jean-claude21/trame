export { localComputers, localPython } from './computers.ts';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { startBox } from '@trame/remote-browser';

type Box = Awaited<ReturnType<typeof startBox>>;

const CHROME = [
  process.env.TRAME_TEST_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
/** The Chrome of this computer, when it has one. */
export const localChrome = (): string | undefined => CHROME.find((p) => p && existsSync(p));

/** The same program as on a real machine, started here; its folder keeps the sign-ins. */
export function localMachines(options: { dir: string; executable: string; local?: boolean }) {
  const running = new Map<string, Box>();
  const folder = (id: string) => join(options.dir, id);
  const there = (id: string) => existsSync(folder(id));
  async function boxOf(id: string, secret: string): Promise<Box> {
    const now = running.get(id);
    if (now) return now;
    const box = await startBox({
      secret,
      profile: folder(id),
      port: 0,
      host: '127.0.0.1',
      executable: options.executable,
      local: options.local ?? false,
    });
    running.set(id, box);
    return box;
  }
  const stop = async (id: string) => {
    await running.get(id)?.close();
    running.delete(id);
  };
  return {
    async make(ask: { secret: string }): Promise<string> {
      const id = randomUUID();
      mkdirSync(folder(id), { recursive: true });
      await boxOf(id, ask.secret);
      return id;
    },
    async speak(id: string, secret: string, path: string, body: unknown, signal: AbortSignal) {
      if (!there(id)) return { status: 404, body: null };
      const { port } = await boxOf(id, secret);
      const r = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal,
      });
      return { status: r.status, body: (await r.json().catch(() => null)) as unknown };
    },
    async viewAddress(id: string): Promise<string> {
      return `ws://127.0.0.1:${running.get(id)?.port ?? 0}/live`;
    },
    async state(id: string): Promise<'awake' | 'asleep' | 'gone'> {
      return running.has(id) ? 'awake' : there(id) ? 'asleep' : 'gone';
    },
    sleep: stop,
    async erase(id: string): Promise<void> {
      await stop(id);
      if (existsSync(options.dir) && readdirSync(options.dir).includes(id))
        rmSync(folder(id), { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
