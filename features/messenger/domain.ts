import { z } from 'zod';

/** A message from the linked phone, as the adapter reads it (Telegram's update, reduced). */
export interface Incoming {
  updateId: number;
  chatId: string;
  from: string;
  text: string;
  file: { id: string; name: string; mime: string; size: number } | null;
  /** A message said aloud: its words become the note (spec 062). */
  voice?: { id: string; mime: string; size: number; seconds: number };
  /** An answer touched under one of Trame's messages (spec 083). */
  touched?: { id: string; message: number; data: string };
}

/** What Trame asks of the messenger (the Telegram bot), given by the server. */
export interface Messenger {
  /** The bot's public name, for the link `https://t.me/<name>?start=<code>`. */
  name: string;
  /** `answers`: words the person may answer with one touch. */
  say(chatId: string, text: string, answers?: { label: string; data: string }[]): Promise<void>;
  /** A touch was received: its answers leave the message, so it is given once. */
  settle?(chatId: string, touch: { id: string; message: number }): Promise<void>;
  /** Shows that something is being done, for what takes a few seconds. */
  working?(chatId: string): Promise<void>;
  download(fileId: string): Promise<Uint8Array>;
}

// A button carries 64 bytes at most: two ids are written short.
const short = (id: string) => Buffer.from(id.replace(/-/g, ''), 'hex').toString('base64url');
const long = (id: string) =>
  Buffer.from(id, 'base64url')
    .toString('hex')
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
/** What the button of a space carries: which kept message, and where it goes (spec 085). */
export const moveData = (change: string, space: string) => `mv:${short(change)}.${short(space)}`;
export function movedBy(data: string): { change: string; space: string } | null {
  const [, change, space] = /^mv:([\w-]{22})\.([\w-]{22})$/.exec(data) ?? [];
  return change && space ? { change: long(change), space: long(space) } : null;
}

/** Codes are six digits or letters: easy to type on a phone, only good for ten minutes. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const CODE_MINUTES = 10;
/** Telegram's bot API downloads files up to 20 MB. */
export const MAX_DOWNLOAD = 20 * 1024 * 1024;

export const MessengerSettings = z.object({ space: z.uuid() });

/** What the bot says: short, in the person's language. */
export interface Replies {
  /** `at`: when Trame files it by itself, as the person's clock says it. */
  kept: (space: string, at?: string) => string;
  /** What was understood of a message said aloud, so that it can be corrected. */
  heard: (text: string) => string;
  notHeard: string;
  notHeardKept: string;
  keptFile: (name: string, space: string) => string;
  linked: (space: string) => string;
  unknown: string;
  badCode: string;
  noFiles: string;
  tooBig: string;
  noSpace: string;
  failed: string;
  noCapture: string;
  /** Over the buttons of the other spaces. */
  elsewhere: string;
  /** Filed, corrected or moved since: it stays where it is. */
  notMoved: string;
  /** What a yes asked for could not be done. */
  notDone: string;
}
export const REPLIES: Record<'fr' | 'en', Replies> = {
  fr: {
    kept: (space, at) =>
      `Gardé dans « ${space} ». ${at ? `Trame le range ${at}.` : 'Ton IA le rangera.'}`,
    heard: (text) => `« ${text} »`,
    notHeard: 'Je n’ai pas pu écouter ce message : écris-le, ou réessaie dans un instant.',
    notHeardKept: 'Je n’ai pas pu écouter ce message : son enregistrement est gardé.',
    keptFile: (name: string, space: string) => `« ${name} » gardé dans « ${space} ».`,
    linked: (space: string) =>
      `Relié. Sans rien choisir, tes messages arrivent dans « ${space} » : écris une note, dis-la en vocal, envoie une photo ou un document.`,
    unknown:
      'Ce compte n’est pas relié. Dans Trame, ouvre Réglages › Services, touche « Relier » et envoie ici le code affiché.',
    badCode:
      'Ce code ne marche pas (dix minutes, une seule fois). Demande-en un nouveau dans Trame.',
    elsewhere: 'Pour le mettre ailleurs, touche un espace :',
    notMoved: 'Je ne l’ai pas déplacé : il a déjà changé, ou cet espace ne le reçoit pas.',
    notDone: 'Je n’ai pas pu le faire : demande-le-moi dans Trame.',
    noFiles:
      'Pas de fichier gardé : le stockage des fichiers n’est pas branché. Ta légende est gardée comme note.',
    tooBig: 'Ce fichier dépasse 20 Mo : la messagerie ne le laisse pas passer.',
    noSpace: 'Choisis dans Trame l’espace où arrivent tes messages (Réglages › Services).',
    failed: 'Pas gardé : réessaie dans un instant.',
    noCapture:
      'Pas gardé : aucune collection ne reçoit les notes rapides dans cet espace. Choisis-la dans Réglages › Espace.',
  },
  en: {
    kept: (space, at) =>
      `Kept in “${space}”. ${at ? `Trame files it ${at}.` : 'Your AI will file it.'}`,
    heard: (text) => `“${text}”`,
    notHeard: 'I could not listen to this message: write it, or try again in a moment.',
    notHeardKept: 'I could not listen to this message: its recording is kept.',
    keptFile: (name: string, space: string) => `“${name}” kept in “${space}”.`,
    linked: (space: string) =>
      `Linked. Unless you choose, your messages arrive in “${space}”: write a note, say it in a voice message, send a photo or a document.`,
    unknown:
      'This account is not linked. In Trame, open Settings › Services, tap “Link” and send the code shown there.',
    badCode: 'This code does not work (ten minutes, once). Ask for a new one in Trame.',
    elsewhere: 'To put it elsewhere, tap a space:',
    notMoved: 'I did not move it: it already changed, or that space does not receive it.',
    notDone: 'I could not do it: ask me in Trame.',
    noFiles: 'No file kept: file storage is not connected. Your caption is kept as a note.',
    tooBig: 'This file is over 20 MB: the messenger does not let it through.',
    noSpace: 'Choose in Trame the space where your messages arrive (Settings › Services).',
    failed: 'Not kept: try again in a moment.',
    noCapture:
      'Not kept: no collection receives quick notes in this space. Choose one in Settings › Space.',
  },
};
export const repliesFor = (locale: string): Replies => (locale === 'fr' ? REPLIES.fr : REPLIES.en);
