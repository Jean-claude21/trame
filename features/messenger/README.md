# @trame/messenger

The messenger door (spec 015, D-015). Telegram is its adapter (`@trame/adapter-telegram`); the
code says `messenger`.

- **Link**: the console gives a one-time code (ten minutes); the person sends it to the bot, which
  ties their Telegram chat to their account. One chat per account; the person picks the space where
  messages arrive when they choose nothing.
- **Receive**: Telegram calls `POST /messenger/telegram` (webhook, never polling: the database
  sleeps), checked by a secret header derived from the bot token. A text becomes a note signed
  `messenger`; a photo or document is dropped as a file (the person's Drive) with its caption as a
  note; a message said aloud is written out (`hear`, spec 062), repeated to the person and kept with its
  recording. The same update twice creates one note. An unknown chat creates nothing.
- **Elsewhere** (`moving.ts`, spec 085): once kept, a button for each other space they may write in. A touch
  writes it there, then undoes it here; filed or corrected since, it stays. No AI is used.
- **Send**: routines with the channel `messenger` reach the linked chat (`say`).
- Without a bot token, the routes answer « not configured » and nothing else changes.
