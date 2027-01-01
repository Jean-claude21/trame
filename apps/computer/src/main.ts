import { existsSync } from 'node:fs';
import { startComputer } from './box.ts';

const secret = process.env.BOX_SECRET ?? '';
if (secret.length < 32) throw new Error('BOX_SECRET is missing');
// Never a program that is not shut in.
if (!existsSync('/usr/bin/bwrap')) throw new Error('bubblewrap is missing');
await startComputer({
  secret,
  dir: process.env.BOX_DIR ?? '/data/runs',
  port: Number(process.env.PORT ?? 8000),
  python: '/usr/bin/python3',
  shut: true,
});
