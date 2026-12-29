// Proves the last copy: restored into a database made for that, compared table by table, removed.
// pnpm --filter @trame/copies check  (on the server, where TRAME_COPIES_DIR and the owner are set)
import { join } from 'node:path';
import { copyDatabase, tryCopy } from './application.ts';

const dir = process.env.TRAME_COPIES_DIR;
const url = process.env.DATABASE_OWNER_URL;
if (!dir || !url) {
  console.error('TRAME_COPIES_DIR and DATABASE_OWNER_URL are needed.');
  process.exit(1);
}
const name = await copyDatabase({ dir, url });
console.log(name, JSON.stringify(await tryCopy(join(dir, name), url)));
