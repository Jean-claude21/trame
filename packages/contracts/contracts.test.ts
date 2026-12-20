import { describe, expect, it } from 'vitest';
import { DatabaseHealthResponse, ErrorResponse, HealthResponse } from './index.ts';

describe('contracts', () => {
  it('accept the documented shapes and refuse others', () => {
    expect(HealthResponse.safeParse({ status: 'ok' }).success).toBe(true);
    expect(HealthResponse.safeParse({ status: 'down' }).success).toBe(false);
    expect(DatabaseHealthResponse.safeParse({ status: 'unconfigured' }).success).toBe(true);
    expect(ErrorResponse.safeParse({ error: { code: 'internal' } }).success).toBe(true);
    expect(ErrorResponse.safeParse({ error: 'internal' }).success).toBe(false);
  });
});
