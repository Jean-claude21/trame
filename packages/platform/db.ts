import pg from 'pg';

export type Database = pg.Pool;

/**
 * One small pool for the server. Idle connections close quickly so a serverless database can
 * sleep when nothing happens; an idle connection error never crashes the process.
 */
export function createDatabase(url: string, onError: (error: Error) => void = () => {}): Database {
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', onError);
  return pool;
}

/** Answers `/health/db`: true when a trivial query succeeds. Never called by `/health`. */
export async function pingDatabase(db: Database): Promise<boolean> {
  try {
    const result = await db.query<{ ok: number }>('select 1 as ok');
    return result.rows[0]?.ok === 1;
  } catch {
    return false;
  }
}
