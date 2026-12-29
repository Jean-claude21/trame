// Brings a copy back: pnpm --filter @trame/copies restore <file>, with TRAME_RESTORE_URL set to an
// EMPTY database. It never writes over anything.
import { restoreCopy } from './application.ts';

const [file] = process.argv.slice(2);
const url = process.env.TRAME_RESTORE_URL;
if (!file || !url) {
  console.error(
    'Usage: TRAME_RESTORE_URL=<an empty database> pnpm --filter @trame/copies restore <file>',
  );
  process.exit(1);
}
await restoreCopy(file, url, process.env.TRAME_RESTORE_ROLE);
console.log('Restored.');
