import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Seals secrets (the services' tokens) with AES-256-GCM under one master key
 * (TRAME_SECRETS_KEY, 32 bytes in base64). The context (`aad`) binds a sealed value to its owner
 * and use: a value copied to another account no longer opens.
 * While a master key replaces another, what the former sealed still opens; what is sealed uses the new one.
 */
export interface Vault {
  seal(plaintext: string, context: string): string;
  open(sealed: string, context: string): string;
}

const VERSION = 'v1';

export function createVault(masterKeyBase64: string, former?: string): Vault {
  const keys = [masterKeyBase64, ...(former ? [former] : [])].map((k) => Buffer.from(k, 'base64'));
  if (keys.some((k) => k.length !== 32))
    throw new Error('TRAME_SECRETS_KEY must be 32 bytes in base64');
  const key = keys[0]!;
  const openWith = (by: Buffer, raw: Buffer, context: string) => {
    const decipher = createDecipheriv('aes-256-gcm', by, raw.subarray(0, 12));
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  };
  return {
    seal(plaintext, context) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(context));
      const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      return `${VERSION}:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')}`;
    },
    open(sealed, context) {
      const [version, payload] = sealed.split(':');
      if (version !== VERSION || !payload) throw new Error('unknown sealed format');
      const raw = Buffer.from(payload, 'base64');
      for (const by of keys.slice(1))
        try {
          return openWith(key, raw, context);
        } catch {
          return openWith(by, raw, context);
        }
      return openWith(key, raw, context);
    },
  };
}
