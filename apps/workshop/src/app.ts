import { timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { Refused, type Refusal, type Row, type Service } from './contract.ts';

const TIME = 20_000;
const AT_ONCE = 4;
/** Runs that wait for a place: past that, better say so than make everyone late. */
const WAITING = 40;
const KEPT_FOR = 60 * 60 * 1000;
const KEPT = 2000;

const STATUS: Partial<Record<Refusal, 400 | 404 | 503 | 504>> = {
  unknown_service: 404,
  invalid_input: 400,
  address_refused: 400,
  too_slow: 504,
  busy: 503,
};
const Run = z.object({
  input: z.record(z.string(), z.unknown()).default({}),
  key: z.string().min(1).max(200).optional(),
});

export interface WorkshopOptions {
  services: Service[];
  fetch: typeof fetch;
  /** Asked for on every door but `/health`; none only where nobody else can come in. */
  token: string | null;
  now?: () => Date;
}

/** The one API of every service. */
export function workshop({
  services,
  fetch,
  token,
  now = () => new Date(),
}: WorkshopOptions): Hono {
  const app = new Hono();
  const described = services.map((s) => ({
    name: s.name,
    title: s.title,
    description: s.description,
    input: z.toJSONSchema(s.input, { io: 'input' }),
    gives: s.gives,
    price: s.price,
  }));
  const refuse = (error: Refused) =>
    Response.json(
      { error: { code: error.code, words: error.words } },
      { status: STATUS[error.code] ?? 422 },
    );

  let busy = 0;
  const line: (() => void)[] = [];
  async function inPlace<T>(run: () => Promise<T>): Promise<T> {
    if (busy >= AT_ONCE) {
      if (line.length >= WAITING) throw new Refused('busy');
      await new Promise<void>((resolve) => line.push(resolve));
    } else busy += 1;
    try {
      return await run();
    } finally {
      const next = line.shift();
      if (next) next();
      else busy -= 1;
    }
  }

  /** What was asked with a number, so that asking again does not work twice. */
  const done = new Map<string, { at: number; rows: Promise<Row[]> }>();
  function once(key: string, run: () => Promise<Row[]>): Promise<Row[]> {
    const at = Date.now();
    for (const [k, v] of done)
      if (at - v.at > KEPT_FOR || done.size > KEPT) done.delete(k);
      else break;
    const known = done.get(key);
    if (known) return known.rows;
    const rows = run();
    done.set(key, { at, rows });
    // One that failed may be asked again.
    rows.catch(() => done.delete(key));
    return rows;
  }

  app.get('/health', (c) => c.json({ status: 'ok' }));
  app.use('/v1/*', async (c, next) => {
    if (token) {
      const said = Buffer.from(c.req.header('authorization')?.replace(/^Bearer /, '') ?? '');
      const kept = Buffer.from(token);
      if (said.length !== kept.length || !timingSafeEqual(said, kept))
        return c.json({ error: { code: 'forbidden', words: '' } }, 401);
    }
    await next();
  });
  app.get('/v1/services', (c) => c.json({ services: described }));
  app.get('/v1/services/:name', (c) => {
    const one = described.find((s) => s.name === c.req.param('name'));
    return one ? c.json(one) : refuse(new Refused('unknown_service'));
  });
  app.post('/v1/services/:name/runs', async (c) => {
    const one = services.find((s) => s.name === c.req.param('name'));
    if (!one) return refuse(new Refused('unknown_service'));
    const asked = Run.safeParse(await c.req.json().catch(() => null));
    const input = asked.success ? one.input.safeParse(asked.data.input) : asked;
    if (!asked.success || !input.success) {
      const issue = input.error?.issues[0];
      return refuse(
        new Refused('invalid_input', `${issue?.path.join('.') ?? ''}: ${issue?.message ?? ''}`),
      );
    }
    const run = () =>
      inPlace(() => one.run(input.data, { fetch, signal: AbortSignal.timeout(TIME), now: now() }));
    try {
      const { key } = asked.data;
      return c.json({ rows: await (key ? once(`${one.name} ${key}`, run) : run()) });
    } catch (error) {
      if (error instanceof Refused) return refuse(error);
      console.error(
        JSON.stringify({
          level: 'error',
          message: 'a service failed',
          service: one.name,
          error: String(error),
        }),
      );
      return refuse(new Refused('unreachable'));
    }
  });
  return app;
}
