import type { Mailer } from '@trame/accounts';
import type { Logger } from '@trame/platform';

/** The same trouble writes once an hour; all of them, ten times a day. */
const AGAIN_MS = 3600_000;
const DAY_MS = 24 * AGAIN_MS;
const DAY_MAX = 10;

/** What may be said of an error: its kind. Its words may quote what someone wrote. */
const kindOf = (error: unknown) => {
  if (!(error instanceof Error)) return null;
  const { code, status } = error as Error & { code?: unknown; status?: unknown };
  const parts = [error.name, code, status].filter(
    (p) => typeof p === 'number' || (typeof p === 'string' && /^[\w.-]{1,60}$/.test(p)),
  );
  return parts.join(' ') || null;
};

export interface AlertsOptions {
  mailer: Mailer;
  to: readonly string[];
  publicUrl: string;
  now?: () => number;
  /** Told of a message that did not leave; never alerts in turn. */
  onUnsent?: (error: unknown) => void;
}

/**
 * Writes to who runs this installation when something breaks (spec 078). Kept in memory: a restart may
 * repeat a message, nothing is written to the database, which may be what broke.
 */
export function createAlerts(options: AlertsOptions) {
  const now = options.now ?? Date.now;
  const seen = new Map<string, { at: number; since: number }>();
  let day = { from: 0, sent: 0 };

  return async function alert(what: string, fields: Record<string, unknown> = {}): Promise<void> {
    if (!options.to.length) return;
    const kind = kindOf(fields.error);
    const route = typeof fields.route === 'string' ? fields.route : null;
    const key = [what, kind, route].join('|');
    const at = now();
    const last = seen.get(key);
    if (last && at - last.at < AGAIN_MS) {
      last.since++;
      return;
    }
    if (at - day.from >= DAY_MS) day = { from: at, sent: 0 };
    if (day.sent >= DAY_MAX) return;
    day.sent++;
    if (seen.size > 200) seen.clear();
    seen.set(key, { at, since: 0 });
    const lines = [
      `${what}${kind ? ` (${kind})` : ''}`,
      route ? `Route : ${route}` : null,
      last?.since ? `Depuis le dernier message / since the last message: ${last.since}` : null,
      new Date(at).toISOString(),
      day.sent === DAY_MAX ? 'Dernier message pour aujourd’hui. / Last message for today.' : null,
      'Le détail est dans les journaux du serveur. / Details are in the server logs.',
      `${options.publicUrl}/admin`,
    ].filter((l) => l !== null);
    const text = lines.join('\n');
    const html = lines
      .map((l) => `<p>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`)
      .join('');
    await Promise.all(
      options.to.map((to) =>
        options.mailer
          .send({ to, subject: `Trame, incident : ${what}`, text, html })
          .catch((error: unknown) => options.onUnsent?.(error)),
      ),
    );
  };
}

/** The same logger, whose errors are also told. */
export const alerting = (
  log: Logger,
  alert: (what: string, fields?: Record<string, unknown>) => Promise<void>,
): Logger => ({
  ...log,
  error: (message, fields) => {
    log.error(message, fields);
    void alert(message, fields);
  },
});
