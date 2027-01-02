/**
 * A spoken conversation in the browser: the microphone goes out as it is heard, the voice plays as it
 * comes and stops as soon as the person speaks over it. It resumes by itself when the line drops.
 */
export interface VoiceSession {
  /** Written words, in the middle of the call. */
  say: (text: string) => void;
  mute: (muted: boolean) => void;
  /** Who makes a sound now, and how loud, from 0 to 1. */
  who: () => 'person' | 'trame' | null;
  level: () => number;
  /** What was used since the last time this was asked. */
  spent: () => VoiceSpent;
  /** Opens the camera on one side, or that one camera, or closes it. Throws `camera` when it is refused. */
  look: (side: Side | null, camera?: string) => Promise<Eyes | null>;
  /** The lamp and the zoom of the open camera, where it has them. */
  tune: (how: { light?: boolean; zoom?: number }) => Promise<void>;
  /** What the camera sees now, in full; null when it is closed. */
  photo: () => Promise<Blob | null>;
  close: () => void;
}
export type Side = 'front' | 'back';
/** The open camera: its picture to show, what it can do, and where one can turn to. */
export interface Eyes {
  stream: MediaStream;
  side: Side;
  camera: string;
  /** The other side of a phone, or the next camera of a computer; null when it is alone. */
  next: { side: Side; camera?: string } | null;
  light: boolean;
  zoom: { min: number; max: number } | null;
}
export interface VoiceSpent {
  /** Seconds listened and spoken. */
  heard: number;
  spoken: number;
  used: {
    /** Pictures sent, of a second each. */
    seen: number;
    /** What was read again at each turn, in tokens, and how much of it was kept from the turn before. */
    text: number;
    audio: number;
    image: number;
    kept: number;
    /** Which of the ticket's voices answered. */
    door: number;
  };
}
export interface VoiceEvents {
  heard: (who: 'person' | 'trame', text: string) => void;
  tool: (call: { id: string; name: string; args: Record<string, unknown> }) => Promise<string>;
  /** Trame finished speaking, or was cut by the person. */
  turn: (cut: boolean) => void;
  /** The camera closed by itself: taken by another program, or unplugged. */
  blind: () => void;
  /** It ended by itself: `microphone` was refused, the service is `full`, or the line is `lost`. */
  ended: (why: 'microphone' | 'full' | 'lost') => void;
}

const IN_RATE = 16_000;
const OUT_RATE = 24_000;
// The microphone's own thread: 40 ms pieces of 16-bit sound.
const WORKLET = `registerProcessor('trame-mic', class extends AudioWorkletProcessor {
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

const toBase64 = (buffer: ArrayBuffer) => {
  let text = '';
  for (const byte of new Uint8Array(buffer)) text += String.fromCharCode(byte);
  return btoa(text);
};
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

interface ServerMessage {
  usageMetadata?: {
    promptTokensDetails?: { modality: string; tokenCount?: number }[];
    cachedContentTokenCount?: number;
  };
  setupComplete?: object;
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data: string } }[] };
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    turnComplete?: boolean;
    interrupted?: boolean;
  };
  toolCall?: { functionCalls: { id: string; name: string; args?: Record<string, unknown> }[] };
  toolCallCancellation?: { ids: string[] };
  sessionResumptionUpdate?: { newHandle?: string; resumable?: boolean };
  goAway?: object;
}

/** The service takes a picture a second at most; one that shows nothing new waits this long. */
const LOOK_EVERY = 1000;
const STILL_FOR = 5000;
const LOOK_SIDE = 768;
/** A coarse view of the picture, and how far two are apart: a hand that trembles is not a change. */
const COARSE = 16;
const MOVED = 5;

/** The camera of a call: a small picture a second while something changes, and a whole one on demand. */
async function openEyes(
  side: Side,
  camera: string | undefined,
  send: (jpeg: string) => void,
  ended: () => void,
) {
  const open = (which: MediaTrackConstraints) =>
    navigator.mediaDevices.getUserMedia({
      video: { ...which, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  const facing = { facingMode: side === 'back' ? 'environment' : 'user' };
  // The camera asked for may have been unplugged since: another one does.
  const stream = await (
    camera
      ? open({ deviceId: { exact: camera } }).catch((error: unknown) => {
          if ((error as Error).name === 'NotAllowedError') throw error;
          return open(facing);
        })
      : open(facing)
  ).catch(() => {
    throw new Error('camera');
  });
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play().catch(() => undefined);
  const canvas = document.createElement('canvas');
  const small = document.createElement('canvas');
  small.width = small.height = COARSE;
  const coarse = small.getContext('2d', { willReadFrequently: true })!;
  const draw = (most: number) => {
    const ratio = Math.min(1, most / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * ratio);
    canvas.height = Math.round(video.videoHeight * ratio);
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
  };
  let last: Uint8ClampedArray | null = null;
  let at = 0;
  const look = () => {
    if (!video.videoWidth) return;
    coarse.drawImage(video, 0, 0, COARSE, COARSE);
    const now = coarse.getImageData(0, 0, COARSE, COARSE).data;
    const apart = last ? now.reduce((n, v, i) => n + Math.abs(v - last![i]!), 0) / now.length : 255;
    if (apart < MOVED && Date.now() - at < STILL_FOR) return;
    last = now;
    at = Date.now();
    draw(LOOK_SIDE);
    send(canvas.toDataURL('image/jpeg', 0.75).split(',')[1]!);
  };
  const timer = setInterval(look, LOOK_EVERY);
  const close = () => {
    clearInterval(timer);
    video.srcObject = null;
    for (const track of stream.getTracks()) track.stop();
  };
  const track = stream.getVideoTracks()[0]!;
  track.addEventListener('ended', () => {
    close();
    ended();
  });
  const cameras = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(
    (d) => d.kind === 'videoinput',
  );
  const is = track.getSettings();
  // Lamp and zoom: not in the browser's types yet.
  const can = (track.getCapabilities?.() ?? {}) as {
    torch?: boolean;
    zoom?: { min: number; max: number };
  };
  const rank = Math.max(
    0,
    cameras.findIndex((d) => d.deviceId === is.deviceId),
  );
  // A phone says which way its cameras look; a computer does not, and the first one looks at the person.
  const sided = is.facingMode === 'user' || is.facingMode === 'environment';
  const now: Side = sided
    ? is.facingMode === 'environment'
      ? 'back'
      : 'front'
    : rank > 0
      ? 'back'
      : side;
  const after = cameras[(rank + 1) % cameras.length];
  return {
    eyes: {
      stream,
      side: now,
      camera: is.deviceId ?? '',
      next:
        cameras.length < 2
          ? null
          : sided
            ? { side: now === 'back' ? 'front' : 'back' }
            : { side: 'front', camera: after!.deviceId },
      light: can.torch === true,
      zoom: can.zoom && can.zoom.max > can.zoom.min ? can.zoom : null,
    } satisfies Eyes,
    tune: ({ light, zoom }: { light?: boolean; zoom?: number }) =>
      track.applyConstraints({
        advanced: [
          {
            ...(light === undefined ? {} : { torch: light }),
            ...(zoom === undefined ? {} : { zoom }),
          } as MediaTrackConstraintSet,
        ],
      }),
    photo: () =>
      new Promise<Blob | null>((resolve) => {
        if (!video.videoWidth) return resolve(null);
        draw(Infinity);
        canvas.toBlob(resolve, 'image/jpeg', 0.9);
      }),
    close,
  };
}

export async function openVoice(
  ticket: Promise<{ addresses: string[] }>,
  on: VoiceEvents,
): Promise<VoiceSession> {
  // Asked first, and at the person's own click: browsers give sound only then.
  const player = new AudioContext({ sampleRate: OUT_RATE });
  const recorder = new AudioContext({ sampleRate: IN_RATE });
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch {
    void player.close();
    void recorder.close();
    // The ticket may still come, or fail: nobody waits for it any more.
    ticket.catch(() => undefined);
    throw new Error('microphone');
  }
  const stopSound = () => {
    for (const track of stream.getTracks()) track.stop();
    void player.close();
    void recorder.close();
  };
  let doors: string[];
  try {
    const module = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    [{ addresses: doors }] = await Promise.all([ticket, recorder.audioWorklet.addModule(module)]);
    URL.revokeObjectURL(module);
  } catch (error) {
    stopSound();
    throw error;
  }
  await Promise.all([player.resume(), recorder.resume()]);

  const listen = (context: AudioContext) => {
    const meter = context.createAnalyser();
    meter.fftSize = 512;
    const data = new Float32Array(meter.fftSize);
    return {
      meter,
      level: () => {
        meter.getFloatTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += v * v;
        return Math.min(1, Math.sqrt(sum / data.length) * 5);
      },
    };
  };
  const mic = listen(recorder);
  const voice = listen(player);
  voice.meter.connect(player.destination);
  const source = recorder.createMediaStreamSource(stream);
  const cutter = new AudioWorkletNode(recorder, 'trame-mic', { numberOfOutputs: 1 });
  source.connect(mic.meter);
  source.connect(cutter);
  // Pulled by the graph, silent: the person never hears themself.
  const silence = recorder.createGain();
  silence.gain.value = 0;
  cutter.connect(silence).connect(recorder.destination);

  let door = 0;
  let socket: WebSocket | null = null;
  let ready = false;
  let closed = false;
  let muted = false;
  let handle: string | undefined;
  let retries = 0;
  let next = 0;
  let heard = 0;
  let spoken = 0;
  const fresh = () => ({ seen: 0, text: 0, audio: 0, image: 0, kept: 0 });
  let used = fresh();
  let camera: Awaited<ReturnType<typeof openEyes>> | null = null;
  /** Which opening is the last asked: an older one that comes late is closed. */
  let looks = 0;
  const shut = () => {
    looks++;
    camera?.close();
    camera = null;
  };
  const playing = new Set<AudioBufferSourceNode>();
  const dropped = new Set<string>();

  const send = (message: object) => {
    if (ready && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };
  const play = (bytes: Uint8Array) => {
    const samples = new Int16Array(bytes.buffer, 0, bytes.byteLength >> 1);
    const buffer = player.createBuffer(1, samples.length, OUT_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i]! / 32768;
    const node = player.createBufferSource();
    node.buffer = buffer;
    node.connect(voice.meter);
    next = Math.max(next, player.currentTime + 0.04);
    node.start(next);
    next += buffer.duration;
    spoken += buffer.duration;
    playing.add(node);
    node.onended = () => playing.delete(node);
  };
  const hush = () => {
    for (const node of playing) node.stop();
    playing.clear();
    next = 0;
  };
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(awake);
    hush();
    shut();
    socket?.close(1000);
    stopSound();
  };

  cutter.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
    if (!ready || muted) return;
    heard += 0.04;
    send({
      realtimeInput: {
        audio: { mimeType: `audio/pcm;rate=${IN_RATE}`, data: toBase64(event.data) },
      },
    });
  };
  // Muted, nothing goes out: a word now and then keeps the line open.
  const awake = setInterval(() => {
    if (muted) send({ realtimeInput: { audioStreamEnd: true } });
  }, 50_000);
  stream.getAudioTracks()[0]?.addEventListener('ended', () => {
    if (closed) return;
    close();
    on.ended('microphone');
  });

  const receive = (message: ServerMessage) => {
    const {
      serverContent: said,
      toolCall,
      toolCallCancellation,
      sessionResumptionUpdate,
    } = message;
    if (sessionResumptionUpdate?.resumable && sessionResumptionUpdate.newHandle)
      handle = sessionResumptionUpdate.newHandle;
    if (message.usageMetadata) {
      for (const { modality, tokenCount = 0 } of message.usageMetadata.promptTokensDetails ?? [])
        if (modality === 'AUDIO') used.audio += tokenCount;
        else if (modality === 'TEXT') used.text += tokenCount;
        else used.image += tokenCount;
      used.kept += message.usageMetadata.cachedContentTokenCount ?? 0;
    }
    for (const id of toolCallCancellation?.ids ?? []) dropped.add(id);
    if (said) {
      if (said.interrupted) hush();
      if (said.inputTranscription?.text) on.heard('person', said.inputTranscription.text);
      if (said.outputTranscription?.text) on.heard('trame', said.outputTranscription.text);
      for (const part of said.modelTurn?.parts ?? [])
        if (part.inlineData) play(fromBase64(part.inlineData.data));
      if (said.turnComplete || said.interrupted) on.turn(Boolean(said.interrupted));
    }
    for (const call of toolCall?.functionCalls ?? [])
      void on
        .tool({ id: call.id, name: call.name, args: call.args ?? {} })
        .catch(() => 'It failed: say so.')
        .then((result) => {
          if (!dropped.has(call.id))
            send({
              toolResponse: {
                functionResponses: [{ id: call.id, name: call.name, response: { result } }],
              },
            });
        });
  };

  const connect = () =>
    new Promise<void>((resolve, reject) => {
      const line = new WebSocket(doors[door]!);
      socket = line;
      const late = setTimeout(() => line.close(), 12_000);
      line.onopen = () =>
        line.send(JSON.stringify({ setup: { sessionResumption: handle ? { handle } : {} } }));
      line.onmessage = async (event: MessageEvent<string | Blob>) => {
        const text = typeof event.data === 'string' ? event.data : await event.data.text();
        const message = JSON.parse(text) as ServerMessage;
        if (message.setupComplete) {
          clearTimeout(late);
          ready = true;
          retries = 0;
          resolve();
        }
        receive(message);
      };
      line.onclose = (event) => {
        clearTimeout(late);
        if (socket !== line) return;
        const opened = ready;
        ready = false;
        // The service's own ceiling: only another voice can answer now.
        const full = event.code === 1011 && /quota|exhausted/i.test(event.reason);
        if (full && !closed && door < doors.length - 1) {
          door++;
          handle = undefined;
          connect().then(resolve, (error: unknown) => {
            reject(error);
            if (!opened) return;
            close();
            on.ended('full');
          });
          return;
        }
        reject(new Error(full ? 'full' : 'lost'));
        if (closed || !opened) return;
        if (full) {
          close();
          on.ended('full');
          return;
        }
        again();
      };
    });
  /** The line dropped: a few tries, further and further apart, then it says so. */
  const again = () => {
    if (closed) return;
    if (!handle || retries >= 4) {
      close();
      on.ended('lost');
      return;
    }
    setTimeout(() => void connect().catch(again), 300 * 2 ** retries++);
  };

  try {
    await connect();
  } catch (error) {
    close();
    throw error;
  }

  return {
    say: (text) => send({ realtimeInput: { text } }),
    mute: (now) => {
      muted = now;
      for (const track of stream.getAudioTracks()) track.enabled = !now;
      if (now) send({ realtimeInput: { audioStreamEnd: true } });
    },
    who: () => (playing.size ? 'trame' : !muted && mic.level() > 0.06 ? 'person' : null),
    level: () => (playing.size ? voice.level() : muted ? 0 : mic.level()),
    spent: () => {
      const now = { heard, spoken, used: { ...used, door } };
      heard = spoken = 0;
      used = fresh();
      return now;
    },
    tune: async (how) => camera?.tune(how),
    look: async (side, which) => {
      // A phone opens one camera at a time.
      shut();
      if (!side || closed) return null;
      const asked = looks;
      const opened = await openEyes(
        side,
        which,
        (data) => {
          // Muted, nothing goes out: neither what is heard nor what is seen.
          if (!ready || muted) return;
          used.seen++;
          send({ realtimeInput: { video: { mimeType: 'image/jpeg', data } } });
        },
        () => {
          camera = null;
          if (!closed) on.blind();
        },
      );
      if (asked !== looks) {
        opened.close();
        return null;
      }
      camera = opened;
      return opened.eyes;
    },
    photo: async () => (await camera?.photo()) ?? null,
    close,
  };
}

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
