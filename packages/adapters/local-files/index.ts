import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * A folder standing in for the person's Drive, in development and tests: one sub-folder per
 * account, the same `Trame › App` path. Never used in production (the server refuses to start).
 */
export function localFiles(root: string) {
  const safe = (s: string) => s.replace(/[^\w.-]+/g, '_');
  return {
    async put(input: {
      account: string;
      path: string[];
      name: string;
      bytes: Uint8Array;
    }): Promise<{ ref: string; link: string }> {
      const dir = join(root, safe(input.account), ...input.path.map(safe));
      await mkdir(dir, { recursive: true });
      const ref = join(
        safe(input.account),
        ...input.path.map(safe),
        `${crypto.randomUUID()}-${safe(input.name)}`,
      );
      await writeFile(join(root, ref), input.bytes);
      return { ref, link: '' };
    },
    async write(input: {
      account: string;
      path: string[];
      name: string;
      bytes: Uint8Array;
    }): Promise<string> {
      const dir = join(safe(input.account), ...input.path.map(safe));
      await mkdir(join(root, dir), { recursive: true });
      const ref = join(dir, safe(input.name));
      await writeFile(join(root, ref), input.bytes);
      return ref;
    },
    async get(ref: string): Promise<Uint8Array | null> {
      if (ref.includes('..')) return null;
      return readFile(join(root, ref)).then(
        (b) => new Uint8Array(b),
        () => null,
      );
    },
    async remove(ref: string): Promise<void> {
      if (ref.includes('..')) return;
      await rm(join(root, ref), { force: true });
    },
  };
}

export type LocalFiles = ReturnType<typeof localFiles>;
