import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { startComputer } from '@trame/remote-computer';

type Box = Awaited<ReturnType<typeof startComputer>>;

/** The Python of this computer, when it has one. */
export const localPython = (): string | undefined =>
  ['python3', 'python'].find((p) => {
    try {
      const said = execFileSync(p, ['--version'], { encoding: 'utf8', stdio: 'pipe' });
      return said.startsWith('Python 3');
    } catch {
      return false;
    }
  });

/** People's computers on this one: a program is not shut in here, so never in production. */
export function localComputers(options: { dir: string; python: string }) {
  const running = new Map<string, Box>();
  const folder = (id: string) => join(options.dir, id);
  async function boxOf(id: string, secret: string): Promise<Box> {
    const now = running.get(id);
    if (now) return now;
    const box = await startComputer({
      secret,
      dir: folder(id),
      port: 0,
      host: '127.0.0.1',
      python: options.python,
      shut: false,
    });
    running.set(id, box);
    return box;
  }
  const stop = async (id: string) => {
    await running.get(id)?.close();
    running.delete(id);
  };
  return {
    async make(): Promise<string> {
      const id = randomUUID();
      mkdirSync(folder(id), { recursive: true });
      return id;
    },
    async speak(id: string, secret: string, path: string, body: unknown, signal: AbortSignal) {
      if (!existsSync(folder(id))) return { status: 404, body: null };
      const { port } = await boxOf(id, secret);
      const r = await fetch(`http://127.0.0.1:${port}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal,
      });
      return { status: r.status, body: (await r.json().catch(() => null)) as unknown };
    },
    async state(id: string): Promise<'awake' | 'asleep' | 'gone'> {
      return running.has(id) ? 'awake' : existsSync(folder(id)) ? 'asleep' : 'gone';
    },
    sleep: stop,
    async erase(id: string): Promise<void> {
      await stop(id);
      rmSync(folder(id), { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
