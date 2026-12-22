import { z } from 'zod';

/** The address a browser gives for its notifications, and the keys only it can open. */
export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** What sends to a browser (its adapter: `@trame/adapter-web-push`). */
export interface Push {
  publicKey: string;
  accepts(target: PushTarget): boolean;
  send(target: PushTarget, text: string): Promise<'sent' | 'gone' | 'failed'>;
}

export const DeviceInput = z.object({
  endpoint: z.url().max(1000),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
  /** « Chrome · Android », as the console names it. */
  label: z.string().trim().min(1).max(80),
});

/** More than anyone uses: past it, the one that has received nothing for the longest goes. */
export const MAX_DEVICES = 20;

export interface Notice {
  title: string;
  body: string;
  /** Where touching it leads, inside Trame. */
  path: string;
}

const cut = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

/** The message as the device's service worker reads it, short enough for one encrypted record. */
export const noticeText = (notice: Notice): string =>
  JSON.stringify({
    title: cut(notice.title, 120),
    body: cut(notice.body, 600),
    path: notice.path,
  });

/** The trial message, in the person's language. */
export const TRIAL = {
  fr: { title: 'Trame', body: 'Tes rappels arriveront ici.' },
  en: { title: 'Trame', body: 'Your reminders will arrive here.' },
} as const;
