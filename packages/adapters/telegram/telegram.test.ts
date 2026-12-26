import { describe, expect, it } from 'vitest';
import { readUpdate, telegramBot, webhookSecret } from './index.ts';

describe('Telegram adapter (spec 015)', () => {
  it('reads a private text, the largest photo, a document; ignores groups and empty updates', () => {
    expect(
      readUpdate({ update_id: 1, message: { chat: { id: 5, type: 'private' }, text: ' Salut ' } }),
    ).toEqual({ updateId: 1, chatId: '5', from: '', text: 'Salut', file: null });
    expect(
      readUpdate({
        update_id: 2,
        message: {
          chat: { id: 5, type: 'private' },
          caption: 'Facture',
          photo: [
            { file_id: 's', file_size: 10 },
            { file_id: 'b', file_size: 900 },
          ],
        },
      })?.file,
    ).toEqual({ id: 'b', name: 'photo.jpg', mime: 'image/jpeg', size: 900 });
    expect(
      readUpdate({
        update_id: 3,
        message: {
          chat: { id: 5 },
          document: { file_id: 'd', file_name: 'bail.pdf', mime_type: 'application/pdf' },
        },
      }),
    ).toMatchObject({ text: '', file: { name: 'bail.pdf', mime: 'application/pdf' } });
    expect(
      readUpdate({
        update_id: 4,
        message: {
          chat: { id: 5 },
          voice: { file_id: 'v', duration: 7, mime_type: 'audio/ogg', file_size: 40 },
        },
      }),
    ).toMatchObject({ text: '', file: null, voice: { id: 'v', seconds: 7, mime: 'audio/ogg' } });
    expect(
      readUpdate({ update_id: 4, message: { chat: { id: -9, type: 'group' }, text: 'x' } }),
    ).toBeNull();
    expect(readUpdate({ update_id: 5, message: { chat: { id: 5 } } })).toBeNull();
    expect(readUpdate(null)).toBeNull();
  });

  it('derives a stable secret and never puts the token in an error', async () => {
    expect(webhookSecret('123:abc')).toBe(webhookSecret('123:abc'));
    expect(webhookSecret('123:abc')).not.toContain('abc');
    const bot = telegramBot({
      token: '123:secret-token',
      fetch: async () => new Response(JSON.stringify({ ok: false }), { status: 401 }),
    });
    await expect(bot.say('5', 'x')).rejects.toThrow('telegram sendMessage: 401');
    await expect(bot.say('5', 'x')).rejects.not.toThrow(/secret-token/);
  });

  it('E8: gives answers as buttons, reads the one touched, and takes them away (spec 083)', async () => {
    const sent: { url: string; body: Record<string, unknown> }[] = [];
    const bot = telegramBot({
      token: '1:t',
      fetch: async (url, init) => {
        sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
        return new Response(JSON.stringify({ ok: true, result: true }));
      },
    });
    await bot.say('5', 'Une idée', [{ label: 'Oui', data: 'idea:x:yes' }]);
    expect(sent[0]!.body.reply_markup).toEqual({
      inline_keyboard: [[{ text: 'Oui', callback_data: 'idea:x:yes' }]],
    });
    const touch = {
      update_id: 9,
      callback_query: {
        id: 'q',
        data: 'idea:x:yes',
        from: { first_name: 'Ada' },
        message: { message_id: 7, chat: { id: 5, type: 'private' } },
      },
    };
    expect(readUpdate(touch)).toMatchObject({
      updateId: 9,
      chatId: '5',
      touched: { id: 'q', message: 7, data: 'idea:x:yes' },
    });
    touch.callback_query.message.chat.type = 'group';
    expect(readUpdate(touch)).toBeNull();
    await bot.settle('5', { id: 'q', message: 7 });
    expect(sent.slice(1).map((s) => s.url.split('/').pop())).toEqual([
      'answerCallbackQuery',
      'editMessageReplyMarkup',
    ]);
  });
});
