/** The person's Drive, as Trame needs it (the adapter speaks the provider's API). */
export interface DriveClient {
  authUrl(state: string): string;
  exchange(code: string): Promise<{
    refreshToken: string;
    accessToken: string;
    expiresAt: number;
    email: string;
  }>;
  refresh(refreshToken: string): Promise<{ accessToken: string; expiresAt: number }>;
  revoke(refreshToken: string): Promise<void>;
  folder(access: string, path: string[]): Promise<string>;
  /** The address of a folder Trame already made, or null: it makes none. */
  folderLink(access: string, name: string): Promise<string | null>;
  upload(
    access: string,
    input: { parent: string; name: string; mime: string; bytes: Uint8Array },
  ): Promise<{ id: string; link: string }>;
  download(access: string, id: string): Promise<Uint8Array | null>;
  /** Writes again a file Trame made, moved and renamed if need be; false when it is gone. */
  rewrite(
    access: string,
    id: string,
    input: { parent: string; name: string; mime: string; bytes: Uint8Array },
  ): Promise<boolean>;
  /** Puts a file Trame made in the bin, where the person can still take it back. */
  bin(access: string, id: string): Promise<void>;
}

/** A folder standing in for the Drive in development and tests. */
export interface LocalStore {
  put(input: {
    account: string;
    path: string[];
    name: string;
    bytes: Uint8Array;
  }): Promise<{ ref: string; link: string }>;
  get(ref: string): Promise<Uint8Array | null>;
  /** Writes a file at its very place, over the one before (the tidy copy, spec 063). */
  write?(input: {
    account: string;
    path: string[];
    name: string;
    bytes: Uint8Array;
  }): Promise<string>;
  /** Removes an original, when its account is deleted (spec 011). */
  remove?(ref: string): Promise<void>;
}

/** Reads the words of a PDF (a library, not a service). */
export type PdfReader = (bytes: Uint8Array) => Promise<string>;
/** Reads the words of an office file; null when it is none (a library, not a service). */
export type OfficeReader = (bytes: Uint8Array, name: string, mime: string) => string | null;
