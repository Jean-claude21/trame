import { z } from 'zod';
import type { Scoped } from './scope.ts';

export const JournalEntry = z.object({
  accountId: z.uuid().nullable(),
  actor: z.string().min(1),
  kind: z.string().min(1),
  subject: z.string().nullable().default(null),
  data: z.record(z.string(), z.unknown()).default({}),
});
export type JournalEntry = z.input<typeof JournalEntry>;

export interface JournalRecord {
  id: number;
  at: Date;
  accountId: string | null;
  actor: string;
  kind: string;
  subject: string | null;
  data: Record<string, unknown>;
}

/** Appends one line to the journal. The database refuses any later change or deletion. */
export async function recordJournal(client: Scoped, entry: JournalEntry): Promise<number> {
  const e = JournalEntry.parse(entry);
  const result = await client.query<{ id: string }>(
    'insert into journal (account_id, actor, kind, subject, data) values ($1, $2, $3, $4, $5) returning id',
    [e.accountId, e.actor, e.kind, e.subject, e.data],
  );
  return Number(result.rows[0]!.id);
}

/** The latest lines in reach of the current scope, newest first. */
export async function readJournal(client: Scoped, limit = 50): Promise<JournalRecord[]> {
  const result = await client.query<{
    id: string;
    at: Date;
    account_id: string | null;
    actor: string;
    kind: string;
    subject: string | null;
    data: Record<string, unknown>;
  }>(
    'select id, at, account_id, actor, kind, subject, data from journal order by id desc limit $1',
    [limit],
  );
  return result.rows.map((row) => ({
    id: Number(row.id),
    at: row.at,
    accountId: row.account_id,
    actor: row.actor,
    kind: row.kind,
    subject: row.subject,
    data: row.data,
  }));
}
