import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';

describe('health', () => {
  it('answers ok without any database (C9)', async () => {
    const response = await createApp().request('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('never calls the database on /health', async () => {
    let calls = 0;
    const app = createApp({
      pingDatabase: async () => {
        calls += 1;
        return true;
      },
    });
    await app.request('/health');
    expect(calls).toBe(0);
  });

  it('reports the database on /health/db', async () => {
    expect((await createApp().request('/health/db')).status).toBe(503);
    const up = createApp({ pingDatabase: async () => true });
    expect(await (await up.request('/health/db')).json()).toEqual({ status: 'ok' });
    const down = createApp({ pingDatabase: async () => false });
    const response = await down.request('/health/db');
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'down' });
  });

  it('answers unknown paths with a code', async () => {
    const response = await createApp().request('/nothing');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: { code: 'not_found' } });
  });
});

describe('unexpected errors (spec 013, C2)', () => {
  it('reports a 500 and never a 404 or a 409', async () => {
    const { Hono } = await import('hono');
    const { AppError } = await import('@trame/platform');
    const seen: string[] = [];
    const feature = new Hono();
    feature.get('/boom', () => {
      throw new Error('database exploded');
    });
    feature.get('/conflict', () => {
      throw new AppError('already_running', 409);
    });
    const app = createApp({ features: [feature], onUnexpected: (_e, route) => seen.push(route) });
    expect((await app.request('/boom')).status).toBe(500);
    expect((await app.request('/conflict')).status).toBe(409);
    expect((await app.request('/nowhere')).status).toBe(404);
    expect(seen).toEqual(['/boom']);
  });
});

describe('download', () => {
  it('leads to the Windows installer (077 A3)', async () => {
    const response = await createApp({ windowsApp: 'https://files.test/trame.exe' }).request(
      '/download/windows',
    );
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://files.test/trame.exe');
  });
});
