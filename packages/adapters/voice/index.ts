/** Structural copy of the assistant feature's shape: an adapter imports no feature. */
interface Tool {
  name: string;
  description: string;
  schema: Record<string, unknown>;
}

export interface VoiceOptions {
  apiKey: string;
  /** In order: each has its own ceiling at the provider, the next one speaks when one is full. */
  models: [string, ...string[]];
  /** The voice's name at the provider. */
  voice: string;
  /** Dollars per minute. */
  price: { heard: number; spoken: number };
}

const HOST = 'generativelanguage.googleapis.com';
const SERVICE =
  'google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
/** One ticket's life: past it, the browser asks for another. */
export const TICKET_MINUTES = 30;

/**
 * Tickets for a spoken conversation. What Trame is, its tools and its voice are fixed here: whoever holds
 * the ticket can only talk with that Trame, once, for a while. The key never leaves the server.
 */
export function voiceTickets({ apiKey, models, voice, price }: VoiceOptions) {
  const one = async (
    model: string,
    ask: { instructions: string; tools: Tool[] },
  ): Promise<string> => {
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
          'model,generationConfig,systemInstruction,tools,inputAudioTranscription,outputAudioTranscription,contextWindowCompression',
        bidiGenerateContentSetup: {
          model: `models/${model}`,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          },
          systemInstruction: { parts: [{ text: ask.instructions }] },
          tools: [
            {
              functionDeclarations: ask.tools.map((t) => ({
                name: t.name,
                description: t.description,
                parametersJsonSchema: t.schema,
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
    async ticket(ask: { instructions: string; tools: Tool[] }): Promise<{ addresses: string[] }> {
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
