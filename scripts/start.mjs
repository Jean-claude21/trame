// The container's entry (spec 019): migrations, then the API (inside, on 8787) and the console
// (the public door, on PORT). If either stops, the other is stopped too and the container exits,
// so Coolify sees the failure instead of a half-working release.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = `${root}apps/server`;
const API_PORT = process.env.TRAME_INTERNAL_PORT ?? '8787';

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
  run(['--import', 'tsx', 'src/main.ts'], server, { PORT: API_PORT }),
  run(['scripts/serve.mjs'], `${root}apps/web`, {
    PORT: process.env.PORT ?? '3000',
    TRAME_API_URL: `http://127.0.0.1:${API_PORT}`,
  }),
];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
}
for (const child of children) child.on('exit', (code) => stop(code ?? 1));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => stop(0));
