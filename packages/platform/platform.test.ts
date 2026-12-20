import { describe, expect, it } from 'vitest';
import { AppError, ConfigError, createEventBus, loadConfig, toErrorBody } from './index.ts';

describe('loadConfig', () => {
  it('applies defaults', () => {
    expect(loadConfig({})).toMatchObject({
      NODE_ENV: 'development',
      PORT: 8787,
      LOG_LEVEL: 'info',
      TRAME_PUBLIC_URL: 'http://localhost:3000',
      TRAME_ADMINS: [],
      TRAME_DEV_SIGN_IN: '0',
    });
    expect(loadConfig({ TRAME_ADMINS: ' ada, bob ,' }).TRAME_ADMINS).toEqual(['ada', 'bob']);
  });

  it('names bad variables without echoing their values', () => {
    try {
      loadConfig({ PORT: 'secret-looking-value' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as ConfigError).variables).toEqual(['PORT']);
      expect((error as Error).message).not.toContain('secret-looking-value');
    }
  });
});

describe('toErrorBody', () => {
  it('keeps a known code and hides anything else', () => {
    expect(toErrorBody(new AppError('spec.not_found', 404))).toEqual({
      status: 404,
      body: { error: { code: 'spec.not_found' } },
    });
    expect(toErrorBody(new Error('database password is wrong'))).toEqual({
      status: 500,
      body: { error: { code: 'internal' } },
    });
  });
});

describe('createEventBus', () => {
  it('delivers in order and keeps going after a failing handler', async () => {
    const seen: string[] = [];
    const errors: string[] = [];
    const bus = createEventBus<{ 'spec.validated': { id: string } }>((name) => errors.push(name));
    bus.on('spec.validated', () => {
      throw new Error('boom');
    });
    bus.on('spec.validated', ({ id }) => {
      seen.push(id);
    });
    await bus.publish('spec.validated', { id: '001' });
    expect(seen).toEqual(['001']);
    expect(errors).toEqual(['spec.validated']);
  });

  it('stops delivering after unsubscribe', async () => {
    const seen: number[] = [];
    const bus = createEventBus<{ tick: number }>();
    const off = bus.on('tick', (n) => {
      seen.push(n);
    });
    await bus.publish('tick', 1);
    off();
    await bus.publish('tick', 2);
    expect(seen).toEqual([1]);
  });
});

describe('logger', () => {
  it('writes one JSON line, hides secrets and connection credentials (C7)', async () => {
    const { createLogger } = await import('./logger.ts');
    const lines: string[] = [];
    const log = createLogger(
      'info',
      (line) => lines.push(line),
      () => new Date(0),
    );
    log.debug('dropped');
    log.info('connected to postgres://user:hunter2@db.example/app', {
      token: 'abc',
      nested: { apiKey: 'k', count: 2 },
    });
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]!);
    expect(entry).toMatchObject({
      level: 'info',
      token: '[redacted]',
      nested: { apiKey: '[redacted]', count: 2 },
    });
    expect(lines[0]).not.toContain('hunter2');
  });
});

describe('config', () => {
  it('treats an empty DATABASE_URL as not configured', async () => {
    const { loadConfig } = await import('./config.ts');
    expect(loadConfig({ DATABASE_URL: '' }).DATABASE_URL).toBeUndefined();
  });
});

describe('vault', () => {
  it('seals and opens, and refuses another context, a tampered value or a wrong key (004 C1)', async () => {
    const { createVault } = await import('./vault.ts');
    const { randomBytes } = await import('node:crypto');
    const key = randomBytes(32).toString('base64');
    const vault = createVault(key);
    const sealed = vault.seal('sk-secret', 'account-a:claude');
    expect(sealed).not.toContain('sk-secret');
    expect(vault.open(sealed, 'account-a:claude')).toBe('sk-secret');
    expect(() => vault.open(sealed, 'account-b:claude')).toThrow();
    const tampered = sealed.slice(0, -4) + (sealed.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    expect(() => vault.open(tampered, 'account-a:claude')).toThrow();
    expect(() =>
      createVault(randomBytes(32).toString('base64')).open(sealed, 'account-a:claude'),
    ).toThrow();
    expect(() => createVault('short')).toThrow(/32 bytes/);
  });
});
