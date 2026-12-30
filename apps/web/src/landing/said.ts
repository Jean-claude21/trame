/** The visitor's words from one public page to the next: this tab alone, and never in an address. */
const KEY = 'trame.said';
export function carrySaid(words: string): void {
  try {
    sessionStorage.setItem(KEY, words);
  } catch {
    // The home page then simply asks again.
  }
}
export function takeSaid(): string {
  try {
    const words = sessionStorage.getItem(KEY) ?? '';
    sessionStorage.removeItem(KEY);
    return words;
  } catch {
    return '';
  }
}
