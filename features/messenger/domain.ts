import { z } from 'zod';

/** A message from the linked phone, as the adapter reads it (Telegram's update, reduced). */
export interface Incoming {
  updateId: number;
  chatId: string;
  from: string;
  text: string;
  file: { id: string; name: string; mime: string; size: number } | null;
}

/** What Trame asks of the messenger (the Telegram bot), given by the server. */
export interface Messenger {
  /** The bot's public name, for the link `https://t.me/<name>?start=<code>`. */
  name: string;
  say(chatId: string, text: string): Promise<void>;
  download(fileId: string): Promise<Uint8Array>;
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
  kept: (space: string) => string;
  keptFile: (name: string, space: string) => string;
  linked: (space: string) => string;
  unknown: string;
  badCode: string;
  noFiles: string;
  tooBig: string;
  noSpace: string;
  failed: string;
  noCapture: string;
}
export const REPLIES: Record<'fr' | 'en', Replies> = {
  fr: {
    kept: (space: string) => `Gardé dans « ${space} ». Ton IA le rangera.`,
    keptFile: (name: string, space: string) => `« ${name} » gardé dans « ${space} ».`,
    linked: (space: string) =>
      `Relié. Tes messages arrivent dans « ${space} » : écris une note, envoie une photo ou un document.`,
    unknown:
      'Ce compte n’est pas relié. Dans Trame, ouvre Réglages › Services, touche « Relier » et envoie ici le code affiché.',
    badCode:
      'Ce code ne marche pas (dix minutes, une seule fois). Demande-en un nouveau dans Trame.',
    noFiles:
      'Pas de fichier gardé : le stockage des fichiers n’est pas branché. Ta légende est gardée comme note.',
    tooBig: 'Ce fichier dépasse 20 Mo : la messagerie ne le laisse pas passer.',
    noSpace: 'Choisis dans Trame l’espace où arrivent tes messages (Réglages › Services).',
    failed: 'Pas gardé : réessaie dans un instant.',
    noCapture:
      'Pas gardé : aucune collection ne reçoit les notes rapides dans cet espace. Choisis-la dans Réglages › Espace.',
  },
  en: {
    kept: (space: string) => `Kept in “${space}”. Your AI will file it.`,
    keptFile: (name: string, space: string) => `“${name}” kept in “${space}”.`,
    linked: (space: string) =>
      `Linked. Your messages arrive in “${space}”: write a note, send a photo or a document.`,
    unknown:
      'This account is not linked. In Trame, open Settings › Services, tap “Link” and send the code shown there.',
    badCode: 'This code does not work (ten minutes, once). Ask for a new one in Trame.',
    noFiles: 'No file kept: file storage is not connected. Your caption is kept as a note.',
    tooBig: 'This file is over 20 MB: the messenger does not let it through.',
    noSpace: 'Choose in Trame the space where your messages arrive (Settings › Services).',
    failed: 'Not kept: try again in a moment.',
    noCapture:
      'Not kept: no collection receives quick notes in this space. Choose one in Settings › Space.',
  },
};
export const repliesFor = (locale: string): Replies => (locale === 'fr' ? REPLIES.fr : REPLIES.en);
