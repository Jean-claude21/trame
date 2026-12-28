/** A web address as it is read: the page to open, and the name of its site. Null when it is none. */
export function siteOf(text: string): { href: string; name: string } | null {
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text.trim()}`);
    if (!url.hostname.includes('.')) return null;
    return { href: url.href, name: url.hostname.replace(/^www\./, '') };
  } catch {
    return null;
  }
}
