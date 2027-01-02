export const IN_RATE = 16_000;
export const OUT_RATE = 24_000;
// The microphone's own thread: 40 ms pieces of 16-bit sound.
export const WORKLET = `registerProcessor('trame-mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.out = new Int16Array(${IN_RATE * 0.04}); this.n = 0; }
  process([input]) {
    const sound = input[0];
    if (sound) for (const v of sound) {
      this.out[this.n++] = Math.max(-1, Math.min(1, v)) * 32767;
      if (this.n === this.out.length) { this.port.postMessage(this.out.slice().buffer); this.n = 0; }
    }
    return true;
  }
});`;

export const toBase64 = (buffer: ArrayBuffer) => {
  let text = '';
  for (const byte of new Uint8Array(buffer)) text += String.fromCharCode(byte);
  return btoa(text);
};
export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Sound asked ahead of the ear, in seconds: past it, the next piece waits. */
const AHEAD = 6;

/**
 * Says pieces one after the other as they come. Made at the person's own click, since browsers give
 * sound only then; `begin` may come later. Resolves once all is heard, or stopped.
 */
export function openSpeaker() {
  const player = new AudioContext({ sampleRate: OUT_RATE });
  void player.resume();
  const stopped = new AbortController();
  const close = () => {
    stopped.abort();
    if (player.state !== 'closed') void player.close();
  };
  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      stopped.signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
    });
  return {
    stop: close,
    async begin(
      parts: string[],
      get: (part: string, signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>,
      onSound: () => void,
    ): Promise<void> {
      let next = 0;
      let started = false;
      try {
        for (const part of parts) {
          await wait(Math.max(0, next - player.currentTime - AHEAD) * 1000);
          if (stopped.signal.aborted) return;
          const reader = (await get(part, stopped.signal)).getReader();
          // A chunk may end in the middle of a sample.
          let rest = new Uint8Array(0);
          for (;;) {
            const { done, value } = await reader.read();
            if (done || stopped.signal.aborted) break;
            const bytes = new Uint8Array(rest.length + value.length);
            bytes.set(rest);
            bytes.set(value, rest.length);
            const whole = bytes.length - (bytes.length % 2);
            rest = bytes.slice(whole);
            if (!whole) continue;
            const samples = new Int16Array(bytes.buffer, 0, whole / 2);
            const buffer = player.createBuffer(1, samples.length, OUT_RATE);
            const channel = buffer.getChannelData(0);
            for (let i = 0; i < samples.length; i++) channel[i] = samples[i]! / 32768;
            const node = player.createBufferSource();
            node.buffer = buffer;
            node.connect(player.destination);
            next = Math.max(next, player.currentTime + 0.08);
            node.start(next);
            next += buffer.duration;
            if (!started) onSound();
            started = true;
          }
        }
        await wait(Math.max(0, next - player.currentTime) * 1000);
      } catch (error) {
        if (!stopped.signal.aborted) throw error;
      } finally {
        close();
      }
    },
  };
}
