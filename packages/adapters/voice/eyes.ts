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

/** The service takes a picture a second at most; one that shows nothing new waits this long. */
const LOOK_EVERY = 1000;
const STILL_FOR = 5000;
const LOOK_SIDE = 768;
/** A coarse view of the picture, and how far two are apart: a hand that trembles is not a change. */
const COARSE = 16;
const MOVED = 5;

/** The camera of a call: a small picture a second while something changes, and a whole one on demand. */
export async function openEyes(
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
