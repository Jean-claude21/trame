import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export interface Ask {
  id: string;
  code: string;
  files: { name: string; base64: string }[];
  data: unknown;
  /** The files promised. */
  gives: string[];
  seconds: number;
  /** Called once at the end; nothing is said there. */
  tell?: string | undefined;
}
export interface Made {
  name: string;
  size: number;
  ok: boolean;
  words: string;
  wrong: string;
}
export interface State {
  state: 'running' | 'done' | 'failed' | 'stopped';
  /** Why it is not done: it broke, took too long, or did not give what it promised. */
  why: 'error' | 'time' | 'files' | 'lost' | null;
  /** The last of what it wrote. */
  said: string;
  files: Made[];
  seconds: number;
}

const SAID = 12_000;
const CHECK_SECONDS = 120;
/** A name without a path, whatever was given. */
export const plainName = (name: string) =>
  basename(name.replaceAll('\\', '/'))
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f:*?"<>|]/g, ' ')
    .replace(/^[.\s]+/, '')
    .trim()
    .slice(0, 120) || 'file';

/** How a program is started: shut in its folder, without internet nor anything of the machine. */
export function shutIn(dir: string, program: string[]): [string, string[]] {
  const env = {
    PATH: '/usr/bin:/bin',
    HOME: '/tmp',
    LANG: 'C.UTF-8',
    MPLCONFIGDIR: '/tmp',
    PYTHONDONTWRITEBYTECODE: '1',
    // What it writes is seen as it goes.
    PYTHONUNBUFFERED: '1',
  };
  return [
    // Memory short, it goes first and the machine stays.
    '/usr/bin/choom',
    [
      ...['-n', '900', '--', '/usr/bin/bwrap'],
      ...['--ro-bind', '/usr', '/usr', '--ro-bind', '/etc', '/etc', '--ro-bind', '/opt', '/opt'],
      ...['--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib'],
      ...['--symlink', 'usr/lib64', '/lib64', '--ro-bind-try', '/var/lib', '/var/lib'],
      ...['--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--bind', dir, '/work'],
      // The folder programs written by an AI often expect: the same one.
      ...['--symlink', '/work', '/mnt/data'],
      ...['--unshare-all', '--die-with-parent', '--new-session', '--chdir', '/work', '--clearenv'],
      ...['--cap-drop', 'ALL', ...Object.entries(env).flatMap(([k, v]) => ['--setenv', k, v])],
      ...program,
    ],
  ];
}

/** One run: its folder, its program, then the check of what it made. */
export class Job {
  readonly dir: string;
  private child: ChildProcess | null = null;
  private stopped = false;
  private readonly began = Date.now();
  private now: State = { state: 'running', why: null, said: '', files: [], seconds: 0 };

  private readonly ask: Ask;
  private readonly how: { python: string; shut: boolean };

  constructor(root: string, ask: Ask, how: { python: string; shut: boolean }) {
    this.ask = ask;
    this.how = how;
    this.dir = join(root, ask.id);
    for (const d of ['in', 'out']) mkdirSync(join(this.dir, d), { recursive: true });
    for (const f of ask.files)
      writeFileSync(join(this.dir, 'in', plainName(f.name)), Buffer.from(f.base64, 'base64'));
    writeFileSync(join(this.dir, 'data.json'), JSON.stringify(ask.data ?? null));
    writeFileSync(join(this.dir, 'program.py'), ask.code);
    this.keep();
  }

  get state(): State {
    return this.now.state === 'running' ? { ...this.now, seconds: this.seconds() } : this.now;
  }
  private seconds = () => Math.round((Date.now() - this.began) / 1000);
  private keep() {
    writeFileSync(join(this.dir, 'state.json'), JSON.stringify(this.now));
  }

  private start(script: string, seconds: number, hear: (text: string) => void) {
    const here = this.how.shut ? '/work' : this.dir;
    const [command, args] = this.how.shut
      ? shutIn(this.dir, [this.how.python, script])
      : [this.how.python, [script]];
    return new Promise<'ok' | 'error' | 'time'>((done) => {
      let late = false;
      const child = spawn(command, args, {
        cwd: this.how.shut ? '/' : here,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: this.how.shut ? {} : { ...process.env, PYTHONUNBUFFERED: '1', PYTHONUTF8: '1' },
      });
      this.child = child;
      const end = setTimeout(() => {
        late = true;
        child.kill('SIGKILL');
      }, seconds * 1000);
      const decoders = [new TextDecoder(), new TextDecoder()];
      [child.stdout, child.stderr].forEach((stream, i) =>
        stream.on('data', (part: Buffer) => hear(decoders[i]!.decode(part, { stream: true }))),
      );
      const over = (how: 'ok' | 'error' | 'time') => {
        clearTimeout(end);
        this.child = null;
        done(how);
      };
      child.on('error', (error) => {
        hear(String(error.message));
        over('error');
      });
      child.on('close', (code) => over(late ? 'time' : code === 0 ? 'ok' : 'error'));
    });
  }

  async run(): Promise<State> {
    const how = await this.start(
      this.how.shut ? '/work/program.py' : join(this.dir, 'program.py'),
      this.ask.seconds,
      (text) => (this.now.said = (this.now.said + text).slice(-SAID)),
    );
    if (this.stopped) return this.end('stopped', null);
    if (how !== 'ok') return this.end('failed', how);
    this.now.files = await this.check();
    if (this.stopped) return this.end('stopped', null);
    const made = new Set(this.now.files.map((f) => f.name));
    for (const name of this.ask.gives.map(plainName))
      if (!made.has(name))
        this.now.files.push({ name, size: 0, ok: false, words: '', wrong: 'missing' });
    return this.now.files.some((f) => !f.ok) ? this.end('failed', 'files') : this.end('done', null);
  }

  /** Opens each file made, in the same shut place, and reads its words back. */
  private async check(): Promise<Made[]> {
    const out = join(this.dir, 'out');
    // A link could lead out of the folder: only real files are given.
    const names = readdirSync(out, { withFileTypes: true }).filter((f) => f.isFile());
    if (!names.length) return [];
    writeFileSync(
      join(this.dir, 'check.py'),
      readFileSync(new URL('./check.py', import.meta.url), 'utf8'),
    );
    let told = '';
    await this.start(
      this.how.shut ? '/work/check.py' : join(this.dir, 'check.py'),
      CHECK_SECONDS,
      (text) => (told += text),
    );
    let read: Record<string, { ok: boolean; words: string; wrong: string }> = {};
    try {
      read = JSON.parse(
        told
          .split('\n')
          .filter((l) => l.startsWith('{'))
          .at(-1) ?? '',
      ) as typeof read;
    } catch {
      // The check itself broke: nothing is said to be right.
    }
    return names.slice(0, 50).map(({ name }) => ({
      name,
      size: statSync(join(out, name)).size,
      ...(read[name] ?? { ok: false, words: '', wrong: 'unread' }),
    }));
  }

  private end(state: State['state'], why: State['why']): State {
    this.now = { ...this.now, state, why, seconds: this.seconds() };
    this.keep();
    return this.now;
  }
  stop() {
    this.stopped = true;
    this.child?.kill('SIGKILL');
  }
}

/** A run of before, as it was kept; found running without its program, the machine stopped under it. */
export function kept(root: string, id: string): State | null {
  const path = join(root, id, 'state.json');
  if (!existsSync(path)) return null;
  const state = JSON.parse(readFileSync(path, 'utf8')) as State;
  return state.state === 'running' ? { ...state, state: 'failed', why: 'lost' } : state;
}
