import { describe, expect, it } from 'vitest';
import type { OutgoingMail } from '@trame/accounts';
import { createLogger } from '@trame/platform';
import { alerting, createAlerts } from './index.ts';

const setup = (send?: () => Promise<void>) => {
  const mails: OutgoingMail[] = [];
  const clock = { at: Date.parse('2026-12-25T10:00:00Z') };
  const unsent: unknown[] = [];
  const alert = createAlerts({
    mailer: { send: send ?? (async (mail) => void mails.push(mail)) },
    to: ['ops@example.com'],
    publicUrl: 'https://console.test',
    now: () => clock.at,
    onUnsent: (error) => unsent.push(error),
  });
  return { alert, mails, clock, unsent };
};

describe('alerts (078)', () => {
  it('writes once, then once an hour with the count (A1)', async () => {
    const { alert, mails, clock } = setup();
    for (let i = 0; i < 5; i++) await alert('assistant failed', { error: new Error('x') });
    expect(mails).toHaveLength(1);
    await alert('calendar sync failed');
    expect(mails).toHaveLength(2);
    clock.at += 3600_000;
    await alert('assistant failed', { error: new Error('x') });
    expect(mails).toHaveLength(3);
    expect(mails[2]!.text).toContain('since the last message: 4');
  });

  it('stops at ten a day, and starts again the next (A2)', async () => {
    const { alert, mails, clock } = setup();
    for (let i = 0; i < 30; i++) await alert(`part ${i} failed`);
    expect(mails).toHaveLength(10);
    expect(mails[9]!.text).toContain('Last message for today');
    clock.at += 24 * 3600_000;
    await alert('part 1 failed');
    expect(mails).toHaveLength(11);
  });

  it('a message that does not leave starts no other (A2)', async () => {
    const { alert, unsent } = setup(async () => {
      throw new Error('mail down');
    });
    await alert('assistant failed');
    expect(unsent).toHaveLength(1);
  });

  it('says the kind of the error, never its words (A3)', async () => {
    const { alert, mails } = setup();
    const error = Object.assign(new Error('awa@example.com wrote « secret »'), {
      code: 'ECONNRESET',
      status: 502,
    });
    const lines: string[] = [];
    alerting(
      createLogger('error', (l) => lines.push(l)),
      alert,
    ).error('assistant failed', {
      error,
      said: 'something private',
    });
    await Promise.resolve();
    expect(lines).toHaveLength(1);
    const all = JSON.stringify(mails);
    expect(all).toContain('ECONNRESET 502');
    expect(all).not.toMatch(/awa@|secret|private/);
  });
});
