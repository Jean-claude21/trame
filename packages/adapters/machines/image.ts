/**
 * Builds the image of the browser, or of the computer, where the machines run, and registers it: run by hand
 * when apps/browser or apps/computer changes.
 * TRAME_MACHINES_KEY=… node packages/adapters/machines/image.ts browser|computer
 */
import { execFileSync } from 'node:child_process';

const API = 'https://api.agent37.com/v1';
const key = process.env.TRAME_MACHINES_KEY;
if (!key) throw new Error('TRAME_MACHINES_KEY is missing');
const call = async (path: string, body?: unknown) => {
  const r = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${(await r.text()).slice(0, 400)}`);
  return (await r.json()) as Record<string, string>;
};
const what = process.argv[2] === 'computer' ? 'computer' : 'browser';
const folder = new URL(`../../../apps/${what}/`, import.meta.url);
const packed = execFileSync(
  'tar',
  ['--exclude=*.test.ts', '-czf', '-', 'Dockerfile', 'package.json', 'src'],
  { cwd: folder, maxBuffer: 50_000_000 },
);
const build = await call('/template-builds', {
  name: process.env.TRAME_IMAGE ?? `trame-${what}`,
  size_bytes: packed.length,
  default_port: 8000,
});
const sent = await fetch(build.upload_url!, { method: 'PUT', body: new Uint8Array(packed) });
if (!sent.ok) throw new Error(`upload: ${sent.status}`);
await call(`/template-builds/${build.id}/start`, {});
for (let state = ''; !['succeeded', 'failed'].includes(state);) {
  await new Promise((r) => setTimeout(r, 10_000));
  const now = await call(`/template-builds/${build.id}/logs?offset=0`);
  if (now.status !== state) console.log((state = now.status!));
  if (state === 'failed') console.log(JSON.stringify(now).slice(-3000));
}
