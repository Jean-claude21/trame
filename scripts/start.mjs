// The container's entry (spec 019): migrations, then the API (inside, on 8787) and the console
// (the public door, on PORT). If either stops, the other is stopped too and the container exits,
// so Coolify sees the failure instead of a half-working release.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = `${root}apps/server`;
const API_PORT = process.env.TRAME_INTERNAL_PORT ?? '8787';
// The workshop (spec 093) is inside too: only the API, which is given its token, may ask it.
const workshop = {
  WORKSHOP_URL: 'http://127.0.0.1:8791',
  WORKSHOP_PORT: '8791',
  WORKSHOP_TOKEN: randomBytes(32).toString('base64url'),
};

function run(args, cwd, env) {
  return spawn(process.execPath, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
}

const migrated = await new Promise((resolve) =>
  run(['--import', 'tsx', 'src/migrate.ts'], server, {}).on('exit', (code) => resolve(code === 0)),
);
if (!migrated) {
  console.error('migrations failed: not starting');
  process.exit(1);
}

const children = [
  run(['--import', 'tsx', 'src/main.ts'], server, { PORT: API_PORT, ...workshop }),
  run(['scripts/serve.mjs'], `${root}apps/web`, {
    PORT: process.env.PORT ?? '3000',
    TRAME_API_URL: `http://127.0.0.1:${API_PORT}`,
  }),
];
// Its own secret and nothing else: it opens pages written by strangers. Trame works without it, so its
// end starts it again and stops nothing.
let atWork;
function work() {
  const { PATH, NODE_ENV, SystemRoot } = process.env;
  atWork = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: `${root}apps/workshop`,
    stdio: 'inherit',
    env: { PATH, NODE_ENV, ...(SystemRoot ? { SystemRoot } : {}), ...workshop },
  });
  atWork.on('exit', () => {
    if (!stopping) setTimeout(work, 5000);
  });
}
let stopping = false;
work();
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of [...children, atWork]) child.kill('SIGTERM');
}
for (const child of children) child.on('exit', (code) => stop(code ?? 1));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => stop(0));
