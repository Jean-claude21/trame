/** Bytes kept a while in memory, for one account: never in the database, never on a disk. */
export class Held<T extends { bytes: Uint8Array }> {
  private readonly all = new Map<string, { value: T; until: number }>();
  constructor(
    private readonly room: number,
    private readonly ms = 3_600_000,
  ) {}
  private prune(now = Date.now()) {
    for (const [key, x] of this.all) if (x.until <= now) this.all.delete(key);
  }
  put(account: string, id: string, value: T): void {
    this.prune();
    this.all.set(`${account} ${id}`, { value, until: Date.now() + this.ms });
    let used = 0;
    // The oldest leave first when the room is short; the newest always stays.
    for (const [key, x] of [...this.all].reverse()) {
      used += x.value.bytes.length;
      if (used > this.room && x.value !== value) this.all.delete(key);
    }
    // Forgotten on time even when nobody comes back.
    setTimeout(() => this.prune(), this.ms + 1000).unref();
  }
  get(account: string, id: string): T | undefined {
    this.prune();
    return this.all.get(`${account} ${id}`)?.value;
  }
  /** All that one account has here, oldest first. */
  of(account: string): [string, T][] {
    this.prune();
    return [...this.all]
      .filter(([key]) => key.startsWith(`${account} `))
      .map(([key, x]) => [key.slice(account.length + 1), x.value]);
  }
}

const HOUR = 3_600_000;
const MOST = 1_000_000;
const plain = (text: string) =>
  text
    .replaceAll('\\/', '/')
    .replace(/\\u0026|&amp;/g, '&')
    .slice(0, MOST);
/**
 * What outside tools answered to a person lately. An address may be opened for them only if it was
 * there word for word: one the AI makes up could carry away what it knows.
 */
export class Answers {
  private readonly all = new Map<string, { text: string; at: number }[]>();
  add(account: string, text: string): void {
    const now = Date.now();
    for (const [key, list] of this.all)
      if ((list.at(-1)?.at ?? 0) < now - HOUR) this.all.delete(key);
    const kept = (this.all.get(account) ?? []).filter((a) => a.at > now - HOUR);
    kept.push({ text: plain(text), at: now });
    let size = 0;
    this.all.set(
      account,
      kept
        .reverse()
        .filter((a) => (size += a.text.length) <= MOST)
        .reverse(),
    );
  }
  holds(account: string, address: string, said = ''): boolean {
    const after = Date.now() - HOUR;
    return (
      address.length > 11 &&
      [{ text: plain(said), at: Date.now() }, ...(this.all.get(account) ?? [])].some(
        (a) => a.at > after && a.text.includes(address),
      )
    );
  }
}
