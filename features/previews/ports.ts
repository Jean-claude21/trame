/** A public page's words and the address it answered from; null when it gives none. */
export type OpenPage = (address: string) => Promise<{ html: string; address: string } | null>;
/** A picture at a public address; null when it is none. */
export type OpenPicture = (address: string) => Promise<{ bytes: Uint8Array; mime: string } | null>;
