import { join } from 'node:path';
import type { MigrationSource } from '@trame/platform';
export * from './domain.ts';
export {
  calendarCallback,
  calendarConnectUrl,
  calendarDisconnect,
  calendarEmail,
  calendarEvents,
  calendarStatus,
  forgetCalendarAccess,
  type Calendar,
} from './application.ts';
export * from './mirror.ts';
export {
  calendarTool,
  CALENDAR_TOOL,
  listSyncs,
  mirroredEvents,
  type CalendarSync,
} from './sync.ts';
export { calendarRoutes, type CalendarRoutesOptions } from './server.ts';
export { localCalendar } from './local.ts';

export const CALENDAR_MIGRATIONS: MigrationSource = {
  scope: 'calendar',
  dir: join(import.meta.dirname, 'migrations'),
};
