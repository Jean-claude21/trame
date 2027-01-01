import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startComputer } from './box.ts';
import { plainName, shutIn, type State } from './job.ts';

const python = ['python3', 'python'].find((p) => {
  try {
    return execFileSync(p, ['--version'], { encoding: 'utf8' }).startsWith('Python 3');
  } catch {
    return false;
  }
});
const secret = 'a'.repeat(40);

it('C3: shuts a program in, without internet nor the environment of the machine', () => {
  const [, args] = shutIn('/data/runs/x', ['python3', '/work/program.py']);
  for (const flag of ['--unshare-all', '--clearenv', '--new-session', '--die-with-parent'])
    expect(args).toContain(flag);
  expect(args).not.toContain('--share-net');
  // Its own folder is the only one it may write in.
  expect(args.filter((a) => a === '--bind')).toHaveLength(1);
  expect(args[args.indexOf('--bind') + 1]).toBe('/data/runs/x');
  expect(args.join(' ')).not.toMatch(/bind \/ |bind \/data /);
});
it('keeps a name and never a path', () => {
  expect(plainName('../../etc/passwd')).toBe('passwd');
  expect(plainName('C:\\x\\budget.xlsx')).toBe('budget.xlsx');
  expect(plainName('..')).not.toMatch(/^\.\.$/);
});

describe.skipIf(!python)('the program of a computer (spec 113)', { timeout: 30_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'trame-computer-'));
  let box: Awaited<ReturnType<typeof startComputer>>;
  const ask = async (path: string, body?: unknown, by = secret) => {
    const r = await fetch(`http://127.0.0.1:${box.port}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${by}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: r.status, body: (await r.json()) as State & { base64?: string } };
  };
  const start = async (code: string, more: Record<string, unknown> = {}) => {
    const id = randomUUID();
    expect((await ask('/run', { id, code, files: [], gives: [], ...more })).status).toBe(200);
    return id;
  };
  const ended = async (id: string) => {
    for (;;) {
      const { body } = await ask(`/run?id=${id}`);
      if (body.state !== 'running') return body;
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  beforeAll(async () => {
    box = await startComputer({ secret, dir, port: 0, host: '127.0.0.1', python: python!, shut: false }); // prettier-ignore
  });
  afterAll(async () => {
    await box?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });

  it('reads what it is given and gives back a checked file, then says so once', async () => {
    let calls = 0;
    const ear = createServer((_, r) => {
      calls += 1;
      r.end();
    });
    await new Promise<void>((done) => ear.listen(0, '127.0.0.1', done));
    const { port } = ear.address() as { port: number };
    const id = await start(
      `import json,os
here=os.path.dirname(os.path.abspath(__file__))
n=int(open(os.path.join(here,'in','n.txt')).read())+json.load(open(os.path.join(here,'data.json')))['more']
open(os.path.join(here,'out','total.csv'),'w').write(f'total\\n{n}\\n')
print('total',n)`,
      {
        files: [{ name: '../n.txt', base64: Buffer.from('40').toString('base64') }],
        data: { more: 2 },
        gives: ['total.csv'],
        tell: `http://127.0.0.1:${port}/told`,
      },
    );
    const end = await ended(id);
    expect(end).toMatchObject({ state: 'done', why: null });
    expect(end.said).toContain('total 42');
    expect(end.files).toMatchObject([{ name: 'total.csv', ok: true }]);
    expect(end.files[0]!.words).toContain('42');
    const { body } = await ask(`/file?id=${id}&name=total.csv`);
    expect(Buffer.from(body.base64!, 'base64').toString()).toContain('42');
    await expect.poll(() => calls).toBe(1);
    ear.close();
  });
  it('C5: is not done when a file is missing, empty or does not open', async () => {
    const write = (name: string, text: string) =>
      `import os\nopen(os.path.join(os.path.dirname(os.path.abspath(__file__)),'out','${name}'),'w').write('${text}')`;
    for (const [code, gives, wrong] of [
      ['pass', ['a.csv'], 'missing'],
      [write('a.csv', ''), ['a.csv'], 'is empty'],
      [write('a.pdf', 'hello'), ['a.pdf'], 'does not open'],
      [write('a.xlsx', 'hello'), [], /does not open/],
    ] as const) {
      const end = await ended(await start(code, { gives }));
      expect(end).toMatchObject({ state: 'failed', why: 'files' });
      expect(end.files[0]!.wrong).toMatch(wrong);
    }
  });
  it('C7: says what broke, and stops what is too long or no longer wanted', async () => {
    const broke = await ended(await start('raise ValueError("no column Price")'));
    expect(broke).toMatchObject({ state: 'failed', why: 'error' });
    expect(broke.said).toContain('no column Price');
    const long = 'import time\nprint("here",flush=True)\ntime.sleep(60)';
    expect(await ended(await start(long, { seconds: 1 }))).toMatchObject({ state: 'failed', why: 'time' }); // prettier-ignore
    const id = await start(long);
    // One at a time.
    expect((await ask('/run', { id: randomUUID(), code: 'pass' })).status).toBe(409);
    await ask('/stop', { id });
    expect(await ended(id)).toMatchObject({ state: 'stopped' });
  });
  it('answers only who has its secret', async () => {
    expect((await ask('/run?id=x', undefined, 'b'.repeat(40))).status).toBe(401);
    expect((await ask(`/run?id=${randomUUID()}`)).status).toBe(404);
  });
});
