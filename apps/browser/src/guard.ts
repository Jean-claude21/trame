import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

/** Accents and case out of the way. */
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** An address of the web, never of a machine or of a private network. */
export function webAddress(given: string, local = false): string | null {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(given) ? given : `https://${given}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (local && host === '127.0.0.1') return url.href;
  if (isIP(host) || !host.includes('.') || /\.(local|internal|localhost|home|lan)$/.test(host))
    return null;
  return url.href;
}

/**
 * What commits the person for good: paying, ordering, erasing. Whatever asks for it, only their own hand
 * does it. In the languages Trame speaks, on the words of the thing clicked.
 */
const FINAL = [
  /\b(pay|buy)( it)? now\b/,
  /^(pay|buy|checkout and pay|place (your |the |my )?order|order now|complete (the |your |my )?(purchase|order|payment|booking))\b/,
  /\b(confirm|submit|authori[sz]e|make|finish)\b.{0,20}\b(order|payment|purchase|booking|transfer)\b/,
  /\b(subscribe|start (my |your )?(trial|subscription|membership))\b.{0,24}(\d|pay|now)/,
  /\b(delete|close|erase|deactivate)\b.{0,20}\b(account|forever|permanently|everything)\b/,
  /\bpermanently (delete|erase|remove)\b/,
  /^(payer|regler|acheter|commander)\b/,
  /\b(passer|valider|confirmer|finaliser|envoyer)\b.{0,20}\b(commande|paiement|achat|reservation|virement)\b/,
  /\b(commander|acheter|payer) (maintenant|et payer|avec)\b/,
  /\bcommande avec obligation de paiement\b/,
  /\b(supprimer|fermer|cloturer|effacer|desactiver)\b.{0,24}\b(compte|definitivement|tout)\b/,
  /^(s.abonner|souscrire)\b/,
];
export const isFinal = (words: string) => FINAL.some((r) => r.test(plain(words).slice(0, 200)));

/** A field only the person fills: a password, a code received, a card. */
export function isSecret(field: { type: string; auto: string; name: string }): boolean {
  if (field.type === 'password') return true;
  if (/\b(current-password|new-password|one-time-code|cc-[a-z-]+)\b/.test(field.auto)) return true;
  return /(card.?(number|num)|carte.?(bancaire|numero)|numero.?(de.?)?carte|\bcvv\b|\bcvc\b|cryptogram|passw|mot.?de.?passe|\biban\b|otp)/.test(
    plain(field.name),
  );
}

export interface Pass {
  /** Until when, in milliseconds. */
  until: number;
  /** May take the hand, or only watch. */
  touch: boolean;
}
const signed = (body: string, secret: string) =>
  createHmac('sha256', secret).update(body).digest('base64url');
/** What opens the live view: written by Trame's server, read by the machine, for a short time. */
export function writePass(pass: Pass, secret: string): string {
  const body = `${pass.until}.${pass.touch ? 1 : 0}`;
  return `${body}.${signed(body, secret)}`;
}
export function readPass(text: string, secret: string, now = Date.now()): Pass | null {
  const [until, touch, mark] = text.split('.');
  if (!until || !touch || !mark) return null;
  const good = Buffer.from(signed(`${until}.${touch}`, secret));
  const given = Buffer.from(mark);
  if (good.length !== given.length || !timingSafeEqual(good, given)) return null;
  return Number(until) > now ? { until: Number(until), touch: touch === '1' } : null;
}

/** The shape of a page as it is given to read: never what a secret field holds. */
export function pageWords(snapshot: string, most = 14_000): string {
  const clean = snapshot
    .split('\n')
    .filter((l) => !/^\s*- \/(url): "?(javascript|data):/.test(l))
    .join('\n');
  return clean.length > most
    ? `${clean.slice(0, most)}\n[… the page goes on: read with from: ${most}]`
    : clean;
}
