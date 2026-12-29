import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  hkdfSync,
  randomBytes,
  sign,
  type KeyObject,
} from 'node:crypto';

/** A browser's address for notifications, as `PushSubscription.toJSON()` gives it. */
export interface PushTarget {
  endpoint: string;
  /** The browser's public key and secret: only it can read what is sent (base64url). */
  p256dh: string;
  auth: string;
}

export interface PushOptions {
  /** Trame's master secret (32 bytes in base64); the sending key is derived from it. */
  masterKey: string;
  /** Who sends, for the push service: an https address or a mailto. */
  subject: string;
  fetch?: typeof fetch;
}

/**
 * The push services of the browsers. The address comes from the browser, so from the person: any
 * other host is refused, and Trame never calls an address someone made up.
 */
const SERVICES = [
  /^fcm\.googleapis\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
  /\.push\.apple\.com$/,
];

const CURVE = 'prime256v1';
const DAY = 24 * 3600;
const b64 = (bytes: Buffer) => bytes.toString('base64url');
const bytes = (text: string) => Buffer.from(text, 'base64url');
const derive = (secret: Buffer, salt: Buffer, info: string | Buffer, length: number) =>
  Buffer.from(hkdfSync('sha256', secret, salt, info, length));

/** The key that signs what Trame sends: always the same one for the same master secret. */
function senderKey(masterKey: string): { publicKey: string; sign: KeyObject } {
  const master = Buffer.from(masterKey, 'base64');
  const pair = createECDH(CURVE);
  for (let turn = 0; ; turn += 1)
    try {
      // Nearly every 32 bytes make a valid key; the next ones are taken when they do not.
      pair.setPrivateKey(derive(master, Buffer.alloc(0), `trame web push ${turn}`, 32));
      break;
    } catch (error) {
      if (turn > 8) throw error;
    }
  const point = pair.getPublicKey();
  return {
    publicKey: b64(point),
    sign: createPrivateKey({
      format: 'jwk',
      key: {
        kty: 'EC',
        crv: 'P-256',
        d: b64(pair.getPrivateKey()),
        x: b64(point.subarray(1, 33)),
        y: b64(point.subarray(33)),
      },
    }),
  };
}

/** Encrypts a message for one browser (RFC 8291, one record). `fixed` serves the RFC's example. */
export function encrypt(
  text: string,
  target: PushTarget,
  fixed: { salt?: Buffer; privateKey?: Buffer } = {},
): Buffer {
  const once = createECDH(CURVE);
  if (fixed.privateKey) once.setPrivateKey(fixed.privateKey);
  else once.generateKeys();
  const salt = fixed.salt ?? randomBytes(16);
  const theirs = bytes(target.p256dh);
  const ours = once.getPublicKey();
  const shared = derive(
    once.computeSecret(theirs),
    bytes(target.auth),
    Buffer.concat([Buffer.from('WebPush: info\0'), theirs, ours]),
    32,
  );
  const cipher = createCipheriv(
    'aes-128-gcm',
    derive(shared, salt, 'Content-Encoding: aes128gcm\0', 16),
    derive(shared, salt, 'Content-Encoding: nonce\0', 12),
  );
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([
    salt,
    size,
    Buffer.from([ours.length]),
    ours,
    // The byte 2 ends the last (here the only) record.
    cipher.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}

export function webPush(options: PushOptions) {
  const key = senderKey(options.masterKey);
  const call = options.fetch ?? fetch;
  const token = (endpoint: string) => {
    const part = (value: unknown) => b64(Buffer.from(JSON.stringify(value)));
    const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
      aud: new URL(endpoint).origin,
      exp: Math.floor(Date.now() / 1000) + DAY / 2,
      sub: options.subject,
    })}`;
    return `${body}.${b64(sign('sha256', Buffer.from(body), { key: key.sign, dsaEncoding: 'ieee-p1363' }))}`;
  };
  return {
    /** What a browser needs to accept messages from this Trame, and from no one else. */
    publicKey: key.publicKey,
    /** Whether the address is one of a browser's push service, with keys that can be used. */
    accepts(target: PushTarget): boolean {
      try {
        const url = new URL(target.endpoint);
        if (url.protocol !== 'https:' || url.port !== '') return false;
        if (!SERVICES.some((host) => host.test(url.hostname))) return false;
        encrypt('', target);
        return bytes(target.auth).length === 16;
      } catch {
        return false;
      }
    },
    /** Hands the message over: `gone` when the browser no longer takes any from this Trame. */
    async send(target: PushTarget, text: string): Promise<'sent' | 'gone' | 'failed'> {
      const answer = await call(target.endpoint, {
        method: 'POST',
        headers: {
          authorization: `vapid t=${token(target.endpoint)}, k=${key.publicKey}`,
          'content-encoding': 'aes128gcm',
          'content-type': 'application/octet-stream',
          // Kept a day for a phone that is off; later, a reminder no longer means anything.
          ttl: String(DAY),
          urgency: 'high',
        },
        body: new Uint8Array(encrypt(text, target)),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      if (!answer) return 'failed';
      if (answer.ok) return 'sent';
      // 404 and 410: turned off or uninstalled. 403: given to another key than this one.
      return [403, 404, 410].includes(answer.status) ? 'gone' : 'failed';
    },
  };
}
