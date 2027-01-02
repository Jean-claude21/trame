import { type Side, type Eyes, openEyes } from './eyes.ts';
import { OUT_RATE, IN_RATE, WORKLET, toBase64, fromBase64 } from './sound.ts';

export type { Side, Eyes } from './eyes.ts';
export { openSpeaker } from './sound.ts';
export { type Note, recordNote } from './note.ts';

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
