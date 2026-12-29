import { spawn } from 'node:child_process';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { copiesIn, LATE_MS, nameOf, nextAt, tooOld } from './domain.ts';

export interface CopiesDeps {
  /** The folder of the copies: on another machine than the database. */
  dir: string;
  /** The role that owns the tables: it reads every row. */
  url: string;
}

/** Runs a PostgreSQL program. The address goes through its environment, never its arguments. */
function run(program: string, args: string[], url?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    if (url) {
      const at = new URL(url);
      Object.assign(env, {
        PGHOST: at.hostname,
        PGPORT: at.port || '5432',
        PGUSER: decodeURIComponent(at.username),
        PGPASSWORD: decodeURIComponent(at.password),
        PGDATABASE: decodeURIComponent(at.pathname.slice(1)),
        ...(at.searchParams.get('sslmode') ? { PGSSLMODE: at.searchParams.get('sslmode')! } : {}),
      });
    }
    const child = spawn(program, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (err = (err + d.toString()).slice(-600)));
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${program} ended ${code}: ${err.trim()}`)),
    );
  });
}

/** The last copy made, or null. */
export async function lastCopy(dir: string): Promise<{ at: Date; bytes: number } | null> {
  const [name] = copiesIn(await readdir(dir).catch(() => []));
  if (!name) return null;
  const { mtime, size } = await stat(join(dir, name));
  return { at: mtime, bytes: size };
}

/** Copies the whole database once a day; a copy is only counted once it is whole and readable. */
export async function copyDatabase({ dir, url }: CopiesDeps, now = new Date()): Promise<string> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const name = nameOf(now);
  const names = await readdir(dir);
  // Two versions run side by side during a release: the second one finds the copy made.
  if (names.includes(name)) return name;
  const part = join(dir, `${name}.${process.pid}.part`);
  const before = process.umask(0o077);
  try {
    await run('pg_dump', ['--format=custom', '--no-owner', '--no-acl', `--file=${part}`], url);
    const listed = await run('pg_restore', ['--list', part]);
    if (!/ TABLE DATA /.test(listed)) throw new Error('the copy holds no table');
    await rename(part, join(dir, name));
  } finally {
    process.umask(before);
    await rm(part, { force: true });
  }
  for (const old of tooOld([...names, name])) await rm(join(dir, old), { force: true });
  return name;
}

/**
 * Brings a copy back into an empty database, in one go or not at all. `role`: the one the server uses,
 * which gets its rights back; the copy holds none.
 */
export async function restoreCopy(file: string, url: string, role?: string): Promise<void> {
  if (role && !/^[a-z_][a-z0-9_]*$/.test(role)) throw new Error('not the name of a role');
  const listed = await run(
    'psql',
    ['-XAtc', "select count(*) from pg_tables where schemaname = 'public'"],
    url,
  );
  if (listed.trim() !== '0') throw new Error('this database is not empty: nothing was done');
  await run(
    'pg_restore',
    ['--no-owner', '--no-acl', '--single-transaction', '--exit-on-error', '--dbname=', file],
    url,
  );
  if (role)
    await run(
      'psql',
      [
        '-Xqv',
        'ON_ERROR_STOP=1',
        '-c',
        `grant usage on schema public to ${role};
         grant select, insert, update, delete on all tables in schema public to ${role};
         grant usage on all sequences in schema public to ${role};
         alter default privileges in schema public grant select, insert, update, delete on tables to ${role};
         alter default privileges in schema public grant usage on sequences to ${role};`,
      ],
      url,
    );
}

const COUNTS = `select format('%s=%s', c.relname, (xpath('/row/n/text()',
  query_to_xml(format('select count(*) as n from public.%I', c.relname), false, true, '')))[1])
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1`;

/** Rows of each table. */
const rowsOf = async (url: string) =>
  new Map(
    (await run('psql', ['-XAtc', COUNTS], url))
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split('=') as [string, string])
      .map(([table, n]) => [table, Number(n)] as const),
  );

/**
 * Proves a copy: brings it back into a database made for that beside the living one, counts each
 * table in both, and removes it. What changed since the copy shows as a difference.
 */
export async function tryCopy(file: string, url: string) {
  const beside = new URL(url);
  const name = `copy_check_${Date.now()}`;
  beside.pathname = `/${name}`;
  await run('psql', ['-Xqc', `create database ${name}`], url);
  try {
    await restoreCopy(file, beside.href);
    const [living, back] = [await rowsOf(url), await rowsOf(beside.href)];
    return {
      tables: back.size,
      rows: [...back.values()].reduce((n, x) => n + x, 0),
      differences: [...new Set([...living.keys(), ...back.keys()])]
        .filter((t) => living.get(t) !== back.get(t))
        .map((t) => ({ table: t, living: living.get(t) ?? null, copy: back.get(t) ?? null })),
    };
  } finally {
    await run('psql', ['-Xqc', `drop database if exists ${name} with (force)`], url);
  }
}

/** Makes the copy each night, and as soon as the hour turns when the last one is late. */
export function startCopies(
  deps: CopiesDeps,
  onDone: (name: string) => void,
  onError: (error: unknown) => void,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const plan = async () => {
    const last = await lastCopy(deps.dir);
    if (stopped) return;
    const now = new Date();
    timer = setTimeout(
      () => {
        void copyDatabase(deps)
          .then(onDone, onError)
          .finally(() => void plan().catch(onError));
      },
      nextAt(now, last?.at ?? null).getTime() - now.getTime(),
    );
    timer.unref();
  };
  void plan().catch(onError);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

/** What the administration shows: when the last copy was made, and whether it is late. */
export async function copiesState(dir: string, now = new Date()) {
  const last = await lastCopy(dir);
  return { last, late: !last || now.getTime() - last.at.getTime() > LATE_MS };
}
