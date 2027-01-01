import { AppError, withAccount, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { submitChange } from '@trame/entries';
import { calendarDisconnect, calendarStatus, type Calendar } from '@trame/calendar';
import { driveDisconnect, driveStatus, type Originals } from '@trame/files';
import { messengerStatus, unlinkMessenger, type Messenger } from '@trame/messenger';
import { lastUses, listTools, patchTool, removeTool, type Tools } from '@trame/tools';
import { forgetOwnAi, readOwnAi, type AssistantDeps } from '@trame/assistant';
import { forgetSite, patchSite, readBrowser, type BrowserDeps } from '@trame/browser';
import type { Line, LinkedDeps } from '@trame/linked';

const plain: Pick<Line, 'usedAt' | 'known' | 'asked' | 'can' | 'writes'> = {
  usedAt: null,
  known: [],
  asked: null,
  writes: true,
  can: { pause: false, leave: true },
};

/** Where each connected account is read and closed: the page knows none of them (spec 109). */
export function linkedDeps(all: {
  db: Database;
  tools: Tools;
  calendar: Calendar;
  originals: Originals;
  messenger: Messenger | null;
  assistant: AssistantDeps | null;
  browser: BrowserDeps | null;
  /** What each of Trame's own doors is called: the name of its maker. */
  names: { calendar: string; files: string; messenger: string };
  onError: (error: unknown) => void;
}): LinkedDeps {
  const { db, tools, calendar, originals, messenger, assistant, browser, names } = all;
  return {
    onError: all.onError,
    sources: [
      {
        kind: 'service',
        async lines(who) {
          const used = await lastUses(db, who);
          return (await listTools(db, who)).map((t) => ({
            id: t.id,
            name: t.name,
            logo: t.preset,
            account: /^https?:/.test(t.address) ? new URL(t.address).hostname : t.address,
            way:
              t.auth === 'oauth' ? ('agreement' as const) : t.auth === 'key' ? ('key' as const) : ('address' as const), // prettier-ignore
            writes: t.actions.some((a) => !a.reads && a.right !== 'no'),
            state: t.paused
              ? ('paused' as const)
              : t.state === 'connected'
                ? ('open' as const)
                : ('broken' as const),
            usedAt: used.get(t.id) ?? null,
            known: [t.id, t.name],
            asked: null,
            can: { pause: true, leave: /^https?:/.test(t.address) },
          }));
        },
        set: (who, id, { paused }) => patchTool(db, tools, who, id, { paused }),
        leave: (who, id) => removeTool(db, tools, who, id),
      },
      {
        kind: 'calendar',
        async lines(who) {
          const now = await calendarStatus(db, calendar, who);
          if (now.state !== 'connected' && now.state !== 'broken') return [];
          const state = now.state === 'broken' ? 'broken' : 'open';
          return [{ ...plain, id: 'own', name: names.calendar, logo: 'calendar', account: now.email, way: 'agreement', writes: now.writes, state }]; // prettier-ignore
        },
        leave: (who) => calendarDisconnect(db, calendar, who),
      },
      {
        kind: 'files',
        async lines(who) {
          const now = await driveStatus(db, originals, who);
          if (now.store !== 'drive' || !now.connected) return [];
          return [{ ...plain, id: 'own', name: names.files, logo: 'files', account: now.email, way: 'agreement', state: 'open' }]; // prettier-ignore
        },
        leave: (who) => driveDisconnect(db, originals, who),
      },
      {
        kind: 'messenger',
        async lines(who) {
          const now = await messengerStatus(db, messenger, who);
          if (!now.linked) return [];
          return [{ ...plain, id: 'own', name: names.messenger, logo: 'messenger', account: now.bot ? `@${now.bot}` : '', way: 'code', state: 'open' }]; // prettier-ignore
        },
        leave: (who) => unlinkMessenger(db, who),
      },
      {
        kind: 'ai',
        async lines(who) {
          const mine = assistant ? (await readOwnAi(assistant, who)).mine : null;
          if (!mine) return [];
          const state = mine.broken ? 'broken' : 'open';
          return [{ ...plain, id: 'own', name: mine.service?.name ?? mine.name, logo: mine.maker, account: mine.name, way: 'key', writes: false, state }]; // prettier-ignore
        },
        leave: (who) => forgetOwnAi(assistant!, who),
      },
      {
        kind: 'site',
        async lines(who) {
          if (!browser) return [];
          return (await readBrowser(db, who)).sites.map((s) => ({
            ...plain,
            id: s.host,
            name: s.host,
            logo: null,
            account: '',
            way: 'hand' as const,
            state: s.paused ? ('paused' as const) : ('open' as const),
            usedAt: new Date(s.usedAt).toISOString(),
            known: [s.host],
            asked: s.asked,
            can: { pause: true, leave: true },
          }));
        },
        set: (who, id, patch) => patchSite(db, who, id, patch),
        leave(who, id) {
          if (!browser) throw new AppError('linked_not_found', 404);
          return forgetSite(browser, who, id);
        },
      },
    ],
    uses: (who, known) =>
      !known.length
        ? Promise.resolve([])
        : withAccount(db, who.id, async (c) => {
            // Named whole in what the routine does, by its id or by its name.
            const rows = await c.query<{ id: string; name: string }>(
              `select id, coalesce(action->>'name', left(action->>'text', 80), action->>'tool', '') as name
               from routines where account_id = $1 and not paused and exists (
                 select 1 from jsonb_path_query(action, 'strict $.**') v
                 where jsonb_typeof(v) = 'string' and lower(v #>> '{}') = any($2::text[]))`,
              [who.id, known.map((k) => k.toLowerCase())],
            );
            return rows.rows;
          }),
    async pause(who, routines) {
      const where = await withAccount(db, who.id, async (c) => {
        const rows = await c.query<{ id: string; space: string }>(
          'select id, space_id as space from routines where account_id = $1 and id = any($2::uuid[])',
          [who.id, routines],
        );
        return rows.rows;
      });
      for (const { id, space } of where)
        await submitChange(db, who, space, {
          ops: [{ op: 'routine.update', routine: id, values: { paused: true } }],
          via: 'console',
        });
    },
  };
}
export type { Account };
