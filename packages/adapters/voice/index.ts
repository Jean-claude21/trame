/** Structural copy of the assistant feature's shape: an adapter imports no feature. */
interface Tool {
  name: string;
  description: string;
  schema: Record<string, unknown>;
}

export interface VoiceOptions {
  apiKey: string;
  model: string;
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
export function voiceTickets({ apiKey, model, voice, price }: VoiceOptions) {
  return {
    async ticket(ask: { instructions: string; tools: Tool[] }): Promise<{ address: string }> {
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
        throw new Error(
          `voice ticket ${response.status}: ${(await response.text()).slice(0, 300)}`,
        );
      const { name } = (await response.json()) as { name: string };
      return { address: `wss://${HOST}/ws/${SERVICE}?access_token=${encodeURIComponent(name)}` };
    },
    /** Millionths of a dollar for seconds heard and spoken. */
    price: (heard: number, spoken: number) =>
      Math.ceil(((heard * price.heard + spoken * price.spoken) / 60) * 1_000_000),
  };
}
