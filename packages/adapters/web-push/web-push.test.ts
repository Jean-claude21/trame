import { createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { encrypt, webPush, type PushTarget } from './index.ts';

const masterKey = Buffer.alloc(32, 7).toString('base64');
// The worked example of RFC 8291, section 5.
const RFC: PushTarget = {
  endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/abc',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  // Published in the RFC itself (section 5 and appendix A): not a secret of ours.
  auth: 'BTBZMqHH6r4Tts7J_aSIgg', // gitleaks:allow
};

describe('web push (spec 038)', () => {
  it('encrypts as the standard’s own example', () => {
    const body = encrypt('When I grow up, I want to be a watermelon', RFC, {
      salt: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'),
      privateKey: Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url'),
    });
    expect(body.toString('base64url')).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('keeps one key per master secret and signs with it', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const push = webPush({
      masterKey,
      subject: 'https://trame.test',
      fetch: async (url, init) => {
        calls.push({ url: String(url), init: init! });
        return new Response(null, { status: 201 });
      },
    });
    expect(webPush({ masterKey, subject: 'x' }).publicKey).toBe(push.publicKey);
    expect(
      webPush({ masterKey: Buffer.alloc(32, 8).toString('base64'), subject: 'x' }).publicKey,
    ).not.toBe(push.publicKey);
    expect(await push.send(RFC, '{"title":"Secret"}')).toBe('sent');
    const headers = calls[0]!.init.headers as Record<string, string>;
    const [, head, body, signature] = /t=([^.]+)\.([^.]+)\.([^,]+),/.exec(headers.authorization!)!;
    expect(JSON.parse(Buffer.from(body!, 'base64url').toString())).toMatchObject({
      aud: 'https://updates.push.services.mozilla.com',
      sub: 'https://trame.test',
    });
    const point = Buffer.from(push.publicKey, 'base64url');
    const key = createPublicKey({
      format: 'jwk',
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: point.subarray(1, 33).toString('base64url'),
        y: point.subarray(33).toString('base64url'),
      },
    });
    const signed = Buffer.from(`${head}.${body}`);
    expect(
      verify(
        'sha256',
        signed,
        { key, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature!, 'base64url'),
      ),
    ).toBe(true);
    // The push service never sees the words.
    expect(Buffer.from(calls[0]!.init.body as Uint8Array).toString('latin1')).not.toContain(
      'Secret',
    );
  });

  it('takes only the addresses of browsers, and says when one is gone', async () => {
    const answering = (status: number) =>
      webPush({ masterKey, subject: 'x', fetch: async () => new Response(null, { status }) });
    const push = answering(410);
    expect(push.accepts(RFC)).toBe(true);
    for (const endpoint of [
      'http://updates.push.services.mozilla.com/a',
      'https://localhost/a',
      'https://169.254.169.254/latest',
      'https://fcm.googleapis.com.evil.test/a',
      'https://evilfcm.googleapis.com/a',
      'https://fcm.googleapis.com:8443/a',
      'nope',
    ])
      expect(push.accepts({ ...RFC, endpoint }), endpoint).toBe(false);
    expect(push.accepts({ ...RFC, p256dh: 'AAAA' })).toBe(false);
    expect(push.accepts({ ...RFC, auth: 'AAAA' })).toBe(false);
    expect(await push.send(RFC, 'x')).toBe('gone');
    expect(await answering(500).send(RFC, 'x')).toBe('failed');
  });
});
