/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/// <reference lib="dom.asynciterable" />
import {
  chromium,
  type BrowserContext,
  type CDPSession,
  type Locator,
  type Page,
} from 'playwright-core';
import { isFinal, isSecret, pageWords, webAddress } from './guard.ts';

export interface Ask {
  do: 'open' | 'read' | 'click' | 'type' | 'choose' | 'press' | 'scroll' | 'back';
  /** An address, for open. */
  url?: string;
  /** The mark of a thing on the page: e12. */
  on?: string;
  text?: string;
  /** Send the field once typed, as Enter does. */
  enter?: boolean;
  /** Reads on from there, for a long page. */
  from?: number;
}
export type Answer =
  | { ok: true; at: string; title: string; page: string; signIn: boolean }
  /** The person's own hand is needed, and why. */
  | { ok: false; need: 'person'; why: 'hand' | 'secret' | 'final'; at: string; title: string }
  | { ok: false; need: null; wrong: string };

const SIZE = { width: 1280, height: 800 };
const STEP = 12_000;
const KEYS = ['Enter', 'Escape', 'Tab', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'];

/** One person's browser: Trame's gestures, and who has the hand. */
export class Hand {
  who: 'trame' | 'person' = 'trame';
  /** Hosts where a password field was on the page while the person had the hand. */
  private seenSecret = false;
  private page!: Page;
  private cast: CDPSession | null = null;
  private readonly context: BrowserContext;
  private readonly local: boolean;
  onFrame: ((jpeg: Buffer) => void) | null = null;
  onMove: (() => void) | null = null;

  private constructor(context: BrowserContext, local: boolean) {
    this.context = context;
    this.local = local;
  }

  static async start(options: {
    profile: string;
    executable?: string | undefined;
    /** Tests only: pages of this very machine may be opened. */
    local?: boolean;
  }): Promise<Hand> {
    const context = await chromium.launchPersistentContext(options.profile, {
      headless: true,
      viewport: SIZE,
      acceptDownloads: false,
      ...(options.executable ? { executablePath: options.executable } : {}),
      args: [
        '--disable-blink-features=AutomationControlled',
        ...(options.local
          ? []
          : ['--host-resolver-rules=MAP 169.254.169.254 ~NOTFOUND, MAP localhost ~NOTFOUND']),
      ],
    });
    const hand = new Hand(context, options.local ?? false);
    await hand.follow(context.pages()[0] ?? (await context.newPage()));
    context.on('page', (page) => void hand.follow(page));
    return hand;
  }

  /** The page in front: the last one opened, and the one before when it closes. */
  private async follow(page: Page) {
    this.page = page;
    page.on('close', () => {
      const left = this.context.pages().at(-1);
      if (this.page === page && left) void this.follow(left);
    });
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) this.onMove?.();
    });
    await page.setViewportSize(this.size).catch(() => undefined);
    if (this.onFrame) await this.watch(this.onFrame);
    this.onMove?.();
  }

  size = SIZE;
  async resize(width: number, height: number) {
    const held = (n: number, low: number, high: number) =>
      Math.min(high, Math.max(low, Math.round(n)));
    this.size = { width: held(width, 320, 1600), height: held(height, 320, 1200) };
    await this.page.setViewportSize(this.size).catch(() => undefined);
  }

  /** Where it is, without what an address may carry after « ? ». */
  async where(): Promise<{ at: string; title: string }> {
    let at = '';
    try {
      const url = new URL(this.page.url());
      at = url.protocol.startsWith('http') ? `${url.origin}${url.pathname}` : '';
    } catch {
      /* nothing open yet */
    }
    return { at, title: (await this.page.title().catch(() => '')).slice(0, 200) };
  }

  async take(who: 'trame' | 'person') {
    if (who === this.who) return { signed: null as string | null };
    if (who === 'person') {
      this.who = who;
      this.seenSecret = await this.hasSecret();
      return { signed: null };
    }
    // What was typed and not sent is not left for the AI to read.
    const still = await this.hasSecret();
    for (const frame of this.page.frames())
      await frame
        .evaluate(() => {
          for (const field of document.querySelectorAll<HTMLInputElement>('input'))
            if (field.type === 'password' || /(cc-|one-time|password)/.test(field.autocomplete))
              field.value = '';
        })
        .catch(() => undefined);
    const { at } = await this.where();
    const signed = this.seenSecret && !still && at ? new URL(at).hostname : null;
    this.seenSecret = false;
    await this.resize(SIZE.width, SIZE.height);
    this.who = who;
    return { signed };
  }
  /** Called at each move of the person, so that a sign-in over several pages is seen. */
  async notice() {
    if (this.who === 'person' && !this.seenSecret) this.seenSecret = await this.hasSecret();
  }
  /** The cursor is in a field: a phone then opens its keyboard. */
  async typing(): Promise<boolean> {
    for (const frame of this.page.frames())
      if (
        await frame
          .evaluate(() => {
            const on = document.activeElement as HTMLElement | null;
            return Boolean(
              on &&
              (on.isContentEditable ||
                on.tagName === 'TEXTAREA' ||
                (on.tagName === 'INPUT' &&
                  !/^(button|submit|checkbox|radio|image|reset|file)$/.test(
                    (on as HTMLInputElement).type,
                  ))),
            );
          })
          .catch(() => false)
      )
        return true;
    return false;
  }
  private async hasSecret(): Promise<boolean> {
    for (const frame of this.page.frames())
      if (
        await frame
          .locator('input[type=password]:visible')
          .count()
          .catch(() => 0)
      )
        return true;
    return false;
  }

  async act(ask: Ask): Promise<Answer> {
    if (this.who === 'person') return this.needs('hand');
    try {
      const stopped = await this.gesture(ask);
      if (stopped) return stopped;
      await this.page
        .waitForLoadState('domcontentloaded', { timeout: STEP })
        .catch(() => undefined);
      await this.page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => undefined);
      // The person may have taken the hand meanwhile: nothing more is read.
      if ((this.who as string) === 'person') return this.needs('hand');
      const signIn = (await this.page.locator('input[type=password]:visible').count()) > 0;
      return { ok: true, ...(await this.where()), page: await this.read(ask.from), signIn };
    } catch (error) {
      const first = error instanceof Error ? error.message.split('\n')[0]! : 'failed';
      return { ok: false, need: null, wrong: first.slice(0, 300) };
    }
  }

  private async needs(why: 'hand' | 'secret' | 'final'): Promise<Answer> {
    // While they have the hand, not even where they are is told.
    const { at, title } = why === 'hand' ? { at: '', title: '' } : await this.where();
    return { ok: false, need: 'person', why, at, title };
  }

  private thing(mark?: string): Locator {
    if (!mark || !/^(f\d+)?e\d+$/.test(mark))
      throw new Error('on is a mark of the page read last, like e12');
    return this.page.locator(`aria-ref=${mark}`);
  }

  private async gesture(ask: Ask): Promise<Answer | null> {
    switch (ask.do) {
      case 'open': {
        const url = webAddress(ask.url ?? '', this.local);
        if (!url) throw new Error('not an address of the web');
        await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
        return null;
      }
      case 'read':
        return null;
      case 'back':
        await this.page.goBack({ timeout: STEP });
        return null;
      case 'scroll':
        await this.page.mouse.wheel(0, ask.text === 'up' ? -700 : 700);
        return null;
      case 'press': {
        if (!KEYS.includes(ask.text ?? ''))
          throw new Error(`press takes one of ${KEYS.join(', ')}`);
        if (ask.text === 'Enter' && (await this.commits())) return this.needs('final');
        await this.page.keyboard.press(ask.text!);
        return null;
      }
      case 'click': {
        const thing = this.thing(ask.on);
        if (isFinal(await wordsOf(thing)) || (await sendsSecret(thing))) return this.needs('final');
        await thing.click({ timeout: STEP });
        return null;
      }
      case 'choose':
        await this.thing(ask.on).selectOption({ label: ask.text ?? '' }, { timeout: STEP });
        return null;
      case 'type': {
        const thing = this.thing(ask.on);
        if (isSecret(await fieldOf(thing))) return this.needs('secret');
        await thing.fill((ask.text ?? '').slice(0, 4000), { timeout: STEP });
        if (ask.enter) {
          if (await this.commits()) return this.needs('final');
          await thing.press('Enter');
        }
        return null;
      }
    }
    throw new Error('unknown gesture');
  }

  /** Enter sends the form the cursor is in: what its button says decides, and a secret field in it too. */
  private async commits(): Promise<boolean> {
    for (const frame of this.page.frames()) {
      const form = await frame
        .evaluate(() => {
          const inside = document.activeElement?.closest('form');
          if (!inside) return null;
          const buttons = inside.querySelectorAll<HTMLElement>(
            'button:not([type=button]):not([type=reset]), input[type=submit], input[type=image]',
          );
          return {
            words: [...buttons].map(
              (b) => b.innerText || b.getAttribute('aria-label') || b.getAttribute('value') || '',
            ),
            fields: [...inside.querySelectorAll('input')].map((i) => ({
              type: i.type,
              auto: i.autocomplete,
              name: `${i.name} ${i.id}`,
            })),
          };
        })
        .catch(() => null);
      if (form && (form.words.some(isFinal) || form.fields.some(isSecret))) return true;
    }
    return false;
  }

  private async read(from = 0): Promise<string> {
    const shape = await this.page.ariaSnapshot({ mode: 'ai', timeout: STEP });
    return pageWords(shape.slice(from));
  }

  /** Forgets a site: its sign-in, and what it kept here. */
  async forget(host: string) {
    const name = host.replace(/^www\./, '');
    const ends = new RegExp(`(^|\\.)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
    await this.context.clearCookies({ domain: ends });
    const session = await this.context.newCDPSession(this.page);
    for (const origin of [`https://${name}`, `https://www.${name}`, `http://${name}`])
      await session
        .send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' })
        .catch(() => undefined);
    await session.detach().catch(() => undefined);
    const { at } = await this.where();
    if (at && ends.test(new URL(at).hostname)) await this.page.goto('about:blank');
  }

  async watch(onFrame: ((jpeg: Buffer) => void) | null) {
    this.onFrame = onFrame;
    await this.cast?.detach().catch(() => undefined);
    this.cast = null;
    if (!onFrame) return;
    const cast = await this.context.newCDPSession(this.page);
    this.cast = cast;
    let last = '';
    cast.on('Page.screencastFrame', ({ data, sessionId }) => {
      // A still page is sent once; a moving one some fifteen times a second.
      if (data !== last) onFrame(Buffer.from(data, 'base64'));
      last = data;
      setTimeout(
        () => void cast.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined),
        60,
      );
    });
    await cast.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 70,
      maxWidth: 1600,
      maxHeight: 1200,
    });
  }

  /** The person's own touch. */
  async touch(m: Record<string, unknown>) {
    const at = [Number(m.x), Number(m.y)] as const;
    const good = at.every(Number.isFinite);
    if (m.a === 'tap' && good) await this.page.mouse.click(...at);
    else if (m.a === 'move' && good) await this.page.mouse.move(...at);
    else if (m.a === 'wheel' && good) {
      await this.page.mouse.move(...at);
      await this.page.mouse.wheel(Number(m.dx) || 0, Number(m.dy) || 0);
    } else if (m.a === 'text' && typeof m.text === 'string')
      await this.page.keyboard.insertText(m.text.slice(0, 4000));
    else if (
      m.a === 'key' &&
      /^(Enter|Backspace|Delete|Tab|Escape|Arrow(Up|Down|Left|Right)|Home|End)$/.test(String(m.key))
    )
      await this.page.keyboard.press(String(m.key));
    else if (m.a === 'back') await this.page.goBack({ timeout: STEP }).catch(() => undefined);
    else if (m.a === 'open') {
      const url = webAddress(String(m.url ?? ''), this.local);
      if (url) await this.page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
    }
  }

  close = () => this.context.close();
}

const wordsOf = (thing: Locator) =>
  thing.evaluate((e) => {
    const on = e.closest('button, a, [role=button], input, label') ?? e;
    return [
      (on as HTMLElement).innerText,
      on.getAttribute('aria-label'),
      on.getAttribute('value'),
      on.getAttribute('title'),
    ]
      .filter(Boolean)
      .join(' ');
  });
/** A button that sends a form where a password or a card is asked: only the person presses it. */
const sendsSecret = async (thing: Locator) =>
  (
    await thing.evaluate((e) => {
      const on = e.closest('button, input');
      const form = on?.closest('form');
      if (!on || !form || !/^(submit|image)$/.test((on as HTMLButtonElement).type)) return [];
      return [...form.querySelectorAll('input')].map((i) => ({
        type: i.type,
        auto: i.autocomplete,
        name: `${i.name} ${i.id}`,
      }));
    })
  ).some(isSecret);
const fieldOf = (thing: Locator) =>
  thing.evaluate((e) => {
    const i = e as HTMLInputElement;
    return {
      type: i.type ?? '',
      auto: i.getAttribute('autocomplete') ?? '',
      name: [i.name, i.id, i.getAttribute('aria-label'), i.placeholder, i.labels?.[0]?.innerText]
        .filter(Boolean)
        .join(' '),
    };
  });
