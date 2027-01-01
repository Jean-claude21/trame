// Applies pending migrations, then exits. Run before each start in every environment.
// It connects as the tables' owner (DATABASE_OWNER_URL), or as DATABASE_URL when only one is set.
import { ACCOUNTS_MIGRATIONS } from '@trame/accounts';
import { MODELS_MIGRATIONS } from '@trame/ready';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { SHARES_MIGRATIONS } from '@trame/shares';
import { PREVIEWS_MIGRATIONS } from '@trame/previews';
import { SYNC_MIGRATIONS } from '@trame/sync';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { CALENDAR_MIGRATIONS } from '@trame/calendar';
import { CONNECTOR_MIGRATIONS } from '@trame/connector';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { MESSENGER_MIGRATIONS } from '@trame/messenger';
import { DEVICES_MIGRATIONS } from '@trame/devices';
import { DATA_MIGRATIONS } from '@trame/data';
import { PLANS_MIGRATIONS } from '@trame/plans';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { ASSISTANT_MIGRATIONS } from '@trame/assistant';
import { DAY_MIGRATIONS } from '@trame/day';
import { SKILLS_MIGRATIONS } from '@trame/skills';
import { BROWSER_MIGRATIONS } from '@trame/browser';
import { COMPUTER_MIGRATIONS } from '@trame/computer';
import { IDEAS_MIGRATIONS } from '@trame/ideas';
import { SERVICES_MIGRATIONS } from '@trame/services';
import { MAIL_MIGRATIONS } from '@trame/mail';
import { ABILITIES_MIGRATIONS } from '@trame/abilities';
import { WORKS_MIGRATIONS } from '@trame/works';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import {
  createDatabase,
  createLogger,
  loadConfig,
  PLATFORM_MIGRATIONS,
  runMigrations,
} from '@trame/platform';

const config = loadConfig(process.env);
const log = createLogger(config.LOG_LEVEL);
const url = config.DATABASE_OWNER_URL ?? config.DATABASE_URL;
if (!url) {
  log.error('migrate needs DATABASE_OWNER_URL or DATABASE_URL');
  process.exit(1);
}
const db = createDatabase(url);
try {
  // The platform first; then each feature that owns tables.
  const applied = await runMigrations(db, [
    PLATFORM_MIGRATIONS,
    ACCOUNTS_MIGRATIONS,
    SPACES_MIGRATIONS,
    STRUCTURE_MIGRATIONS,
    FILES_MIGRATIONS,
    SYNC_MIGRATIONS,
    CALENDAR_MIGRATIONS,
    TOOLS_MIGRATIONS,
    ASSISTANT_MIGRATIONS,
    IDEAS_MIGRATIONS,
    SERVICES_MIGRATIONS,
    CONNECTOR_MIGRATIONS,
    ENTRIES_MIGRATIONS,
    ROUTINES_MIGRATIONS,
    ACCESS_MIGRATIONS,
    MESSENGER_MIGRATIONS,
    DEVICES_MIGRATIONS,
    DATA_MIGRATIONS,
    PLANS_MIGRATIONS,
    SHARES_MIGRATIONS,
    MODELS_MIGRATIONS,
    PREVIEWS_MIGRATIONS,
    MAIL_MIGRATIONS,
    UNDERSTANDING_MIGRATIONS,
    DAY_MIGRATIONS,
    SKILLS_MIGRATIONS,
    BROWSER_MIGRATIONS,
    COMPUTER_MIGRATIONS,
    ABILITIES_MIGRATIONS,
    WORKS_MIGRATIONS,
  ]);
  log.info('migrations applied', { count: applied.length, applied });
} catch (error) {
  log.error('migration failed', { error });
  process.exitCode = 1;
} finally {
  await db.end();
}
