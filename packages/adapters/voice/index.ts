/** Structural copy of the assistant feature's shape: an adapter imports no feature. */
interface Tool {
  name: string;
  description: string;
  schema: Record<string, unknown>;
}

/** How a person likes their calls; the first of each is what everyone starts with. */
export interface CallSet {
  voice: string;
  /** How long it waits once they stop speaking. */
  patience: 'normal' | 'quick' | 'long';
  /** Answers at once, or thinks a little first. */
  thinking: 'fast' | 'deep';
  /** Whether speaking over it makes it stop. */
  cuts: boolean;
  /** How finely it reads the camera. */
  detail: 'normal' | 'light';
  /** Whether it speaks by itself when what it sees calls for it. */
  watches: boolean;
}
const SILENCE = { quick: 500, normal: 800, long: 1600 } as const;

export interface VoiceOptions {
  apiKey: string;
  /** In order: each has its own ceiling at the provider, the next one speaks when one is full. */
  models: [string, ...string[]];
  /** The voice's name at the provider. */
  voice: string;
  /** Dollars per minute. */
  price: { heard: number; spoken: number };
  /** What each model asks for a minute of camera, and the part it asks for words kept from the turn before. */
  each: { seen: number; kept: number }[];
  /** Dollars per million tokens read again at each turn. */
  again: { text: number; audio: number; image: number };
}
/** What the provider counts for a second of sound heard. */
const HEARD_A_SECOND = 25;

const HOST = 'generativelanguage.googleapis.com';
const SERVICE =
  'google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
/** One ticket's life: past it, the browser asks for another. */
export const TICKET_MINUTES = 30;

/**
 * Tickets for a spoken conversation. What Trame is, its tools and its voice are fixed here: whoever holds
 * the ticket can only talk with that Trame, once, for a while. The key never leaves the server.
 */
export function voiceTickets({ apiKey, models, voice, price, each, again }: VoiceOptions) {
  const one = async (
    model: string,
    ask: {
      instructions: string;
      tools: Tool[];
      set?: CallSet | undefined;
      locale?: string | undefined;
    },
  ): Promise<string> => {
    const set = ask.set;
    const now = Date.now();
    const response = await fetch(`https://${HOST}/v1beta/auth_tokens`, {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        uses: 1,
        expireTime: new Date(now + TICKET_MINUTES * 60_000).toISOString(),
        newSessionExpireTime: new Date(now + 60_000).toISOString(),
        // Everything but where to resume, which only the browser knows.
        fieldMask:
          'model,generationConfig,systemInstruction,tools,realtimeInputConfig,proactivity,inputAudioTranscription,outputAudioTranscription,contextWindowCompression',
        bidiGenerateContentSetup: {
          model: `models/${model}`,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              // Said with the accent of their language, whatever the voice.
              languageCode: ask.locale === 'fr' ? 'fr-FR' : 'en-US',
              voiceConfig: { prebuiltVoiceConfig: { voiceName: set?.voice ?? voice } },
            },
            ...(set?.detail === 'light' ? { mediaResolution: 'MEDIA_RESOLUTION_LOW' } : {}),
            ...(set?.thinking === 'deep' ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}),
          },
          realtimeInputConfig: {
            automaticActivityDetection: { silenceDurationMs: SILENCE[set?.patience ?? 'normal'] },
            ...(set && !set.cuts ? { activityHandling: 'NO_INTERRUPTION' } : {}),
          },
          proactivity: { proactiveAudio: true, ...(set?.watches ? { proactiveVideo: true } : {}) },
          systemInstruction: { parts: [{ text: ask.instructions }] },
          tools: [
            {
              functionDeclarations: ask.tools.map((t) => ({
                name: t.name,
                description: t.description,
                parametersJsonSchema: t.schema,
                // Thinking, it speaks while its tools work: it takes them no other way.
                ...(set?.thinking === 'deep' ? { behavior: 'NON_BLOCKING' } : {}),
              })),
            },
          ],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          contextWindowCompression: { slidingWindow: {} },
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(`voice ticket ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const { name } = (await response.json()) as { name: string };
    return `wss://${HOST}/ws/${SERVICE}?access_token=${encodeURIComponent(name)}`;
  };
  return {
    /** One ticket per model, in order; a spare that fails is left out. */
    async ticket(ask: {
      instructions: string;
      tools: Tool[];
      set?: CallSet | undefined;
      locale?: string | undefined;
    }): Promise<{ addresses: string[] }> {
      const [first, ...spare] = await Promise.allSettled(models.map((model) => one(model, ask)));
      const addresses = [first!, ...spare].flatMap((t) =>
        t.status === 'fulfilled' ? [t.value] : [],
      );
      if (!addresses.length) throw (first as PromiseRejectedResult).reason;
      return { addresses };
    },
    /** Millionths of a dollar for seconds heard and spoken. */
    price: (heard: number, spoken: number) =>
      Math.ceil(((heard * price.heard + spoken * price.spoken) / 60) * 1_000_000),
    /** And for the camera, and the conversation the model reads again at each turn. */
    context(
      heard: number,
      used: {
        seen: number;
        text: number;
        audio: number;
        image: number;
        kept: number;
        door: number;
      },
    ): number {
      const model = each[used.door] ?? each[0] ?? { seen: 0, kept: 1 };
      // The sound of the turn itself is already in the minutes heard.
      const audio = Math.max(0, used.audio - heard * HEARD_A_SECOND);
      const whole = used.text + audio + used.image;
      const cost = used.text * again.text + audio * again.audio + used.image * again.image;
      const off = whole ? Math.min(1, used.kept / whole) * (1 - model.kept) : 0;
      return Math.ceil(cost * (1 - off) + (used.seen / 60) * model.seen * 1_000_000);
    },
  };
}

/** Recorded messages, written out word for word in the language they are said in. */
export function voiceNotes({
  apiKey,
  model,
  price,
}: {
  apiKey: string;
  model: string;
  /** Dollars per million tokens. */
  price: { input: number; output: number };
}) {
  return {
    async hear(sound: {
      bytes: Uint8Array;
      mime: string;
    }): Promise<{ text: string; cost: number }> {
      const response = await fetch(`https://${HOST}/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  inlineData: {
                    mimeType: sound.mime,
                    data: Buffer.from(sound.bytes).toString('base64'),
                  },
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(50_000),
      });
      if (!response.ok)
        throw new Error(`voice note ${response.status}: ${(await response.text()).slice(0, 300)}`);
      const said = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      return {
        text: (said.candidates?.[0]?.content?.parts ?? [])
          .map((p) => p.text ?? '')
          .join('')
          .trim(),
        cost: Math.ceil(
          (said.usageMetadata?.promptTokenCount ?? 0) * price.input +
            (said.usageMetadata?.candidatesTokenCount ?? 0) * price.output,
        ),
      };
    },
  };
}

/** Sound of one second: 16-bit, 24 kHz. */
const SECOND = 48_000;
/** What the provider counts for a second of sound. */
const TOKENS_A_SECOND = 25;

/** Written words said aloud, as they are made. */
export function voiceWords({
  apiKey,
  model,
  voice,
  price,
}: {
  apiKey: string;
  model: string;
  voice: string;
  /** Dollars per million tokens of sound. */
  price: number;
}) {
  return {
    async *say(text: string, signal?: AbortSignal, named?: string): AsyncGenerator<Uint8Array> {
      const late = AbortSignal.timeout(90_000);
      const response = await fetch(`https://${HOST}/v1beta/interactions`, {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: true,
          // Nothing of what is said stays at the provider.
          store: false,
          input: [{ type: 'user_input', content: [{ type: 'text', text }] }],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice: named ?? voice }] },
        }),
        signal: signal ? AbortSignal.any([signal, late]) : late,
      });
      if (!response.ok || !response.body)
        throw new Error(`voice words ${response.status}: ${(await response.text()).slice(0, 300)}`);
      const decoder = new TextDecoder();
      let rest = '';
      for await (const bytes of response.body) {
        rest += decoder.decode(bytes, { stream: true });
        const lines = rest.split('\n');
        rest = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data:') || !line.includes('"audio"')) continue;
          const { delta } = JSON.parse(line.slice(5)) as {
            delta?: { type?: string; data?: string };
          };
          if (delta?.type === 'audio' && delta.data) yield Buffer.from(delta.data, 'base64');
        }
      }
    },
    price: (bytes: number) => Math.ceil((bytes / SECOND) * TOKENS_A_SECOND * price),
  };
}
