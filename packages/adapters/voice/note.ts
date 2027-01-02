import { IN_RATE, WORKLET } from './sound.ts';

/** A message being recorded. */
export interface Note {
  level: () => number;
  /** Its sound, or null when nothing was heard in it. */
  stop: () => Promise<Blob | null>;
  cancel: () => void;
}
/** Under this, a recording is a click or a silent room. */
const NOTE_LEAST = { seconds: 0.4, peak: 0.02 };

const wav = (pieces: Int16Array[], rate: number): Blob => {
  const size = pieces.reduce((n, p) => n + p.byteLength, 0);
  const head = new DataView(new ArrayBuffer(44));
  const word = (at: number, text: string) =>
    [...text].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  head.setUint32(4, 36 + size, true);
  word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  word(36, 'data');
  head.setUint32(40, size, true);
  return new Blob([head.buffer, ...(pieces as Int16Array<ArrayBuffer>[])], { type: 'audio/wav' });
};

/** Records a message, the same way in every browser. Throws `microphone` when it is refused. */
export async function recordNote(): Promise<Note> {
  const recorder = new AudioContext({ sampleRate: IN_RATE });
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch {
    void recorder.close();
    throw new Error('microphone');
  }
  const close = () => {
    for (const track of stream.getTracks()) track.stop();
    if (recorder.state !== 'closed') void recorder.close();
  };
  const pieces: Int16Array[] = [];
  let peak = 0;
  let level = 0;
  try {
    const module = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await recorder.audioWorklet.addModule(module);
    URL.revokeObjectURL(module);
    await recorder.resume();
    const cutter = new AudioWorkletNode(recorder, 'trame-mic', { numberOfOutputs: 1 });
    cutter.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      const piece = new Int16Array(event.data);
      pieces.push(piece);
      let sum = 0;
      for (const v of piece) sum += (v / 32768) ** 2;
      const loud = Math.sqrt(sum / piece.length);
      peak = Math.max(peak, loud);
      level = Math.min(1, loud * 5);
    };
    const silence = recorder.createGain();
    silence.gain.value = 0;
    recorder.createMediaStreamSource(stream).connect(cutter);
    cutter.connect(silence).connect(recorder.destination);
  } catch (error) {
    close();
    throw error;
  }
  return {
    level: () => level,
    stop: async () => {
      close();
      const seconds = pieces.reduce((n, p) => n + p.length, 0) / IN_RATE;
      return seconds < NOTE_LEAST.seconds || peak < NOTE_LEAST.peak ? null : wav(pieces, IN_RATE);
    },
    cancel: close,
  };
}
