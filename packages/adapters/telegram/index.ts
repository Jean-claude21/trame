import { createHash } from 'node:crypto';

/** What Trame reads in a Telegram update (the shape of the messenger feature's `Incoming`). */
export interface Incoming {
  updateId: number;
  chatId: string;
  /** The sender's name, for the bot's first answer only. */
  from: string;
  text: string;
  file: { id: string; name: string; mime: string; size: number } | null;
  /** A message said aloud, to be written out. */
  voice?: { id: string; mime: string; size: number; seconds: number };
  /** A button touched under one of the bot's messages. */
  touched?: { id: string; message: number; data: string };
}

interface Update {
  update_id?: number;
  callback_query?: {
    id: string;
    data?: string;
    from?: { first_name?: string };
    message?: { message_id: number; chat?: { id?: number; type?: string } };
  };
  message?: {
    chat?: { id?: number; type?: string };
    from?: { first_name?: string };
    text?: string;
    caption?: string;
    photo?: { file_id: string; file_size?: number; width?: number }[];
    voice?: { file_id: string; mime_type?: string; file_size?: number; duration?: number };
    document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
  };
}

/** Reads an update from a private chat; anything else (groups, edits, stickers alone) is null. */
export function readUpdate(body: unknown): Incoming | null {
  const update = body as Update;
  const touch = update?.callback_query;
  if (touch) {
    const { message: under, data } = touch;
    if (typeof update.update_id !== 'number' || !under?.chat?.id || !data) return null;
    if (under.chat.type && under.chat.type !== 'private') return null;
    return {
      updateId: update.update_id,
      chatId: String(under.chat.id),
      from: touch.from?.first_name ?? '',
      text: '',
      file: null,
      touched: { id: touch.id, message: under.message_id, data },
    };
  }
  const message = update?.message;
  if (typeof update?.update_id !== 'number' || !message?.chat?.id) return null;
  if (message.chat.type && message.chat.type !== 'private') return null;
  const photo = message.photo?.length ? message.photo[message.photo.length - 1]! : null;
  const file = message.document
    ? {
        id: message.document.file_id,
        name: message.document.file_name ?? 'document',
        mime: message.document.mime_type ?? 'application/octet-stream',
        size: message.document.file_size ?? 0,
      }
    : photo
      ? { id: photo.file_id, name: 'photo.jpg', mime: 'image/jpeg', size: photo.file_size ?? 0 }
      : null;
  const text = (message.text ?? message.caption ?? '').trim();
  const { voice } = message;
  if (!text && !file && !voice) return null;
  return {
    updateId: update.update_id,
    chatId: String(message.chat.id),
    from: message.from?.first_name ?? '',
    text,
    file,
    ...(voice
      ? {
          voice: {
            id: voice.file_id,
            mime: voice.mime_type ?? 'audio/ogg',
            size: voice.file_size ?? 0,
            seconds: voice.duration ?? 0,
          },
        }
      : {}),
  };
}

/** A few short words stand side by side; longer or more go two by two. */
function inRows<T extends { label: string }>(answers: T[]): T[][] {
  if (answers.length <= 3 && answers.every((a) => a.label.length <= 12)) return [answers];
  const rows: T[][] = [];
  for (let i = 0; i < answers.length; i += 2) rows.push(answers.slice(i, i + 2));
  return rows;
}

/** Where Telegram calls Trame, and the header carrying the secret. */
export const WEBHOOK_PATH = '/messenger/telegram';
export const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

/** The secret Telegram sends back in each webhook call, derived from the token (never stored). */
export const webhookSecret = (token: string) =>
  createHash('sha256').update(`trame-webhook:${token}`).digest('hex').slice(0, 48);

/**
 * The bot, through Telegram's HTTP API. Errors carry the method and the status only: the token is
 * in the address and must never reach a log.
 */
export function telegramBot(options: { token: string; fetch?: typeof fetch }) {
  const send = options.fetch ?? fetch;
  const base = `https://api.telegram.org/bot${options.token}`;
  async function api<T>(method: string, body: Record<string, unknown>): Promise<T> {
    const response = await send(`${base}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const answer = (await response.json().catch(() => null)) as { ok?: boolean; result?: T } | null;
    if (!response.ok || !answer?.ok) throw new Error(`telegram ${method}: ${response.status}`);
    return answer.result as T;
  }
  return {
    async name(): Promise<string> {
      return (await api<{ username: string }>('getMe', {})).username;
    },
    async say(
      chatId: string,
      text: string,
      answers?: { label: string; data: string }[],
    ): Promise<void> {
      await api('sendMessage', {
        chat_id: chatId,
        text,
        link_preview_options: { is_disabled: true },
        ...(answers?.length
          ? {
              reply_markup: {
                inline_keyboard: inRows(answers).map((row) =>
                  row.map((a) => ({ text: a.label, callback_data: a.data })),
                ),
              },
            }
          : {}),
      });
    },
    /** Stops the button's spinner and takes the buttons away. */
    async settle(chatId: string, touch: { id: string; message: number }): Promise<void> {
      await Promise.all([
        api('answerCallbackQuery', { callback_query_id: touch.id }),
        api('editMessageReplyMarkup', { chat_id: chatId, message_id: touch.message }),
      ]);
    },
    async download(fileId: string): Promise<Uint8Array> {
      const { file_path } = await api<{ file_path: string }>('getFile', { file_id: fileId });
      const response = await send(`https://api.telegram.org/file/bot${options.token}/${file_path}`);
      if (!response.ok) throw new Error(`telegram file: ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    },
    /** « is writing… », while a message said aloud is listened to. */
    async working(chatId: string): Promise<void> {
      await api('sendChatAction', { chat_id: chatId, action: 'typing' });
    },
    async listen(url: string): Promise<void> {
      await api('setWebhook', {
        url,
        secret_token: webhookSecret(options.token),
        allowed_updates: ['message', 'callback_query'],
        drop_pending_updates: false,
      });
    },
  };
}
export type TelegramBot = ReturnType<typeof telegramBot>;
