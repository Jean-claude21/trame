import { describe, expect, it } from 'vitest';
import { deviceLabel } from './push.ts';

describe('the name of a device (spec 038)', () => {
  it('tells the browser and the machine apart', () => {
    const chrome = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0';
    expect(deviceLabel(`Mozilla/5.0 (Linux; Android 10; K) ${chrome} Mobile Safari/537.36`)).toBe(
      'Chrome · Android',
    );
    expect(
      deviceLabel(`Mozilla/5.0 (Windows NT 10.0; Win64) ${chrome} Safari/537.36 Edg/140.0`),
    ).toBe('Edge · Windows');
    const safari = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/604.1';
    expect(deviceLabel(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${safari}`)).toBe(
      'Safari · iPhone',
    );
    const mac = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${safari}`;
    expect(deviceLabel(mac)).toBe('Safari · Mac');
    expect(deviceLabel(mac, 5)).toBe('Safari · iPad');
    expect(deviceLabel('something else')).toBe('Web');
  });
});
