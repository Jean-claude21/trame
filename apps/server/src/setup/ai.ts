// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { type ConnectorDeps } from '@trame/connector';
import { callSeconds, callSpent } from '@trame/plans';
import { type AssistantDeps } from '@trame/assistant';
import { voiceNotes, voiceTickets, voiceWords } from '@trame/adapter-voice';
import { OPENAI } from '@trame/adapter-openai';
import { CLAUDE } from '@trame/adapter-anthropic';
import { GEMINI } from '@trame/adapter-gemini';
import { anyService, ROUTERS, routed } from '@trame/adapter-routers';
import { type Tools } from '@trame/tools';
import { guardedFetch } from '@trame/adapter-mcp-client';
import { writeOffice, type readOffice } from '@trame/adapter-office';
import type { Config, Database, Logger, Vault } from '@trame/platform';

/** Trame's own AI: what thinks, speaks and listens, and what one person may use in a day. */
export function setupAi({
  config,
  log,
  db,
  connector,
  tools,
  readers,
  picture,
  sealing,
}: Readonly<{
  config: Config;
  log: Logger;
  db: Database;
  connector: ConnectorDeps;
  tools: Tools;
  readers: { pdf: (bytes: Uint8Array) => Promise<string>; office: typeof readOffice };
  picture: NonNullable<AssistantDeps['picture']>;
  sealing: (key: string) => Vault;
}>): AssistantDeps {
  // Trame's own AI: the model behind it, and what one person may use in a day. Prices are dollars per
  // million tokens; what is read twice may cost less, so the day's count is never under the truth.
  const strongModel = (Array.isArray(OPENAI.models) ? OPENAI.models : []).find(
    (x) => x.id === config.TRAME_AI_STRONG_MODEL,
  );
  return {
    db,
    brain: config.TRAME_AI_KEY
      ? OPENAI.brain(config.TRAME_AI_KEY, {
          id: config.TRAME_AI_MODEL,
          input: 0.1,
          output: 0.5,
        })
      : null,
    strong:
      strongModel && config.TRAME_AI_KEY ? OPENAI.brain(config.TRAME_AI_KEY, strongModel) : null,
    own: config.TRAME_SECRETS_KEY
      ? {
          vault: sealing(config.TRAME_SECRETS_KEY),
          makers: [
            OPENAI,
            CLAUDE,
            GEMINI,
            ...ROUTERS.map((r) => routed(r)),
            anyService({ fetch: guardedFetch() }),
          ],
        }
      : null,
    voice: config.TRAME_VOICE_KEY
      ? voiceTickets({
          apiKey: config.TRAME_VOICE_KEY,
          models: [config.TRAME_VOICE_MODEL, config.TRAME_VOICE_SPARE],
          voice: config.TRAME_VOICE_NAME,
          price: { heard: 0.005, spoken: 0.018 },
          // Read on 02/01/2027: the main voice sees for less, the spare one keeps what it read for less.
          each: [config.TRAME_VOICE_MODEL, config.TRAME_VOICE_SPARE].map((name) =>
            name === 'gemini-live-1' ? { seen: 0.015, kept: 0.05 } : { seen: 0.002, kept: 1 },
          ),
          again: { text: 0.75, audio: 3, image: 1 },
        })
      : null,
    mouth: config.TRAME_VOICE_KEY
      ? voiceWords({
          apiKey: config.TRAME_VOICE_KEY,
          model: config.TRAME_MOUTH_MODEL,
          voice: config.TRAME_VOICE_NAME,
          // The price of 2027: today's is half of it.
          price: 18,
        })
      : null,
    ear: config.TRAME_VOICE_KEY
      ? voiceNotes({
          apiKey: config.TRAME_VOICE_KEY,
          model: config.TRAME_EAR_MODEL,
          price: { input: 1.25, output: 7.5 },
        })
      : null,
    readers,
    office: writeOffice,
    picture,
    onError: (error) => log.error('assistant: a part failed', { error }),
    onRefused: (refusal) => log.info('assistant: refused', { ...refusal }),
    // What people say is never logged: only on a developer’s own machine, to follow the AI.
    ...(config.NODE_ENV === 'development' && config.LOG_LEVEL === 'debug'
      ? {
          onTool: (name: string, args: Record<string, unknown>, answer: string) =>
            log.debug('assistant gesture', { name, args, answer }),
        }
      : {}),
    connector,
    tools,
    callSeconds: (accountId, used) => callSeconds(db, accountId, used),
    callSpent: (accountId, before, seconds) => callSpent(db, accountId, before, seconds),
    dailyLimit: Math.round(config.TRAME_AI_DAILY * 1_000_000),
  };
}
