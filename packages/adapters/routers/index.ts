import { openaiBrain } from '@trame/adapter-openai';
import { chatBrain, type Look } from './chat.ts';

export { chatBrain } from './chat.ts';

/** A model as a person chooses it: prices per million tokens, in the money of the service. */
export interface Model {
  id: string;
  name: string;
  /** Who made it. */
  by?: string;
  input: number;
  output: number;
  /** Reads pictures by itself. */
  sees?: boolean;
}

/** What tells one router from another; everything else is the common format. */
export interface Router {
  id: string;
  name: string;
  keys: string;
  base: string;
  /** What it is paid in, when it is not dollars. */
  money?: 'XOF';
  /** One search on the internet, in that money. */
  search: number;
  step?: number;
  saysCost?: boolean;
  /** One line of its public list; null: not for Trame. */
  model(line: never): Model | null;
}

/** Sees and searches for the models that cannot, with the same key; the first one proposed, too. */
const HELPER = 'openai/gpt-6-luna';
const AN_HOUR = 3_600_000;

interface RodiumLine {
  id: string;
  rodiumai_display_name?: string;
  rodiumai_provider?: { name?: string };
  rodiumai_status?: string;
  rodiumai_pricing?: { input_per_1m?: string | null; output_per_1m?: string | null };
  rodiumai_capabilities?: {
    supports_tools?: boolean;
    supports_vision?: boolean;
    output_modalities?: string[] | null;
  };
}
interface OpenRouterLine {
  id: string;
  name: string;
  pricing: { prompt: string; completion: string };
  supported_parameters?: string[];
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
}
interface VercelLine {
  id: string;
  name: string;
  type: string;
  owned_by?: string;
  pricing?: { input?: string; output?: string };
  supported_parameters?: string[];
  modalities?: { input?: string[] };
}

export const ROUTERS: Router[] = [
  {
    id: 'rodiumai',
    name: 'RodiumAi',
    keys: 'https://www.rodiumai.io/dashboard',
    base: 'https://api.rodiumai.io/v1',
    // Paid in RODI: one is one CFA franc. A search is ten dollars a thousand, rounded up.
    money: 'XOF',
    search: 10,
    step: 0.1,
    model(m: RodiumLine) {
      const can = m.rodiumai_capabilities;
      const words = can?.output_modalities ?? ['text'];
      if (!can?.supports_tools || m.rodiumai_status === 'unavailable') return null;
      // What speaks or draws answers in another way.
      if (words.length !== 1 || words[0] !== 'text' || /realtime|audio|image/.test(m.id))
        return null;
      return {
        id: m.id,
        name: m.rodiumai_display_name || m.id,
        by: m.rodiumai_provider?.name || labOf(m.id),
        input: Number(m.rodiumai_pricing?.input_per_1m ?? NaN),
        output: Number(m.rodiumai_pricing?.output_per_1m ?? NaN),
        sees: Boolean(can.supports_vision),
      };
    },
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    keys: 'https://openrouter.ai/settings/keys',
    base: 'https://openrouter.ai/api/v1',
    search: 0.02,
    saysCost: true,
    model(m: OpenRouterLine) {
      if (!m.supported_parameters?.includes('tools')) return null;
      if (m.architecture?.output_modalities?.some((o) => o !== 'text')) return null;
      const [by, name] = m.name.includes(': ') ? m.name.split(/: (.*)/) : [labOf(m.id), m.name];
      return {
        id: m.id,
        name: name || m.name,
        by: by!,
        input: Number(m.pricing.prompt) * 1e6,
        output: Number(m.pricing.completion) * 1e6,
        sees: Boolean(m.architecture?.input_modalities?.includes('image')),
      };
    },
  },
  {
    id: 'vercel',
    name: 'Vercel AI Gateway',
    keys: 'https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys',
    base: 'https://ai-gateway.vercel.sh/v1',
    search: 0.01,
    model(m: VercelLine) {
      if (m.type !== 'language' || !m.supported_parameters?.includes('tools')) return null;
      // The same model answered later, or faster at twice the price.
      if (/-(batch|fast)$/.test(m.id)) return null;
      return {
        id: m.id,
        name: m.name,
        by: labOf(m.id),
        input: Number(m.pricing?.input ?? NaN) * 1e6,
        output: Number(m.pricing?.output ?? NaN) * 1e6,
        sees: Boolean(m.modalities?.input?.includes('image')),
      };
    },
  },
];

const LABS: Record<string, string> = {
  openai: 'OpenAI',
  xai: 'xAI',
  zai: 'Z.ai',
  deepseek: 'DeepSeek',
  minimax: 'MiniMax',
  moonshotai: 'Moonshot AI',
};
function labOf(id: string): string {
  const lab = id.split('/')[0]!.replace(/^~/, '');
  return LABS[lab] ?? lab.charAt(0).toUpperCase() + lab.slice(1);
}

/** What can be proposed: a price is known, the first choice first, then one maker after another. */
export function readList(router: Router, lines: unknown[]): Model[] {
  const groups = new Map<string, Model[]>();
  for (const line of lines) {
    const m = router.model(line as never);
    if (!m || !(m.input >= 0 && m.output >= 0)) continue;
    // Six meaningful digits: what is left of a division is not a price.
    const each = { ...m, input: +m.input.toPrecision(6), output: +m.output.toPrecision(6) };
    groups.set(m.by ?? '', [...(groups.get(m.by ?? '') ?? []), each]);
  }
  const all = [...groups.values()].flat();
  return [...all.filter((m) => m.id === HELPER), ...all.filter((m) => m.id !== HELPER)];
}

/** A router as one of the makers a person may choose. */
export function routed(router: Router, options: { fetch?: typeof fetch } = {}) {
  const send = options.fetch ?? fetch;
  let known: Model[] = [];
  let until = 0;
  let reading: Promise<Model[]> | null = null;

  async function read(): Promise<Model[]> {
    try {
      const response = await send(`${router.base}/models`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`the list of ${router.id} answered ${response.status}`);
      const found = readList(router, ((await response.json()) as { data: unknown[] }).data);
      if (!found.length) throw new Error(`the list of ${router.id} is empty`);
      known = found;
      until = Date.now() + AN_HOUR;
    } catch (error) {
      // Yesterday's list is worth more than none; it is asked for again in a minute.
      until = Date.now() + 60_000;
      if (!known.length) throw error;
    }
    return known;
  }
  async function models(): Promise<Model[]> {
    if (Date.now() < until && known.length) return known;
    return (reading ??= read().finally(() => (reading = null)));
  }

  return {
    id: router.id,
    name: router.name,
    keys: router.keys,
    router: true,
    ...(router.money ? { money: router.money } : {}),
    models,
    brain(apiKey: string, model: Model) {
      const { base, step, saysCost } = router;
      const own = chatBrain({
        apiKey,
        base,
        model: model.id,
        price: model,
        step,
        saysCost,
        fetch: options.fetch,
      });
      const helper = async () => {
        const price = (await models()).find((m) => m.id === HELPER);
        if (!price) throw new Error(`${router.id} has no model to help`);
        const { search } = router;
        return openaiBrain({ apiKey, model: HELPER, price, search, endpoint: `${base}/responses` });
      };
      return {
        think: own.think,
        look: async (ask: Look) =>
          model.sees && ask.mime.startsWith('image/') ? own.look(ask) : (await helper()).look(ask),
        search: async (ask: { question: string; locale: string }) => (await helper()).search(ask),
      };
    },
  };
}

/** Any other service that speaks the common format, at the address the person gives. */
export function anyService(options: { fetch: typeof fetch }) {
  return {
    id: 'other',
    name: '',
    open: true,
    models: [] as Model[],
    brain: (apiKey: string, model: Model, address?: string) =>
      chatBrain({ apiKey, base: address!, model: model.id, price: model, fetch: options.fetch }),
  };
}
