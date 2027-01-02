import { useRef, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { Face, myPhoto } from '@/shared/ui/Face.tsx';
import * as m from '@/paraglide/messages.js';

const SIDE = 256;

/** The middle square of a picture, small, as base64: the original never leaves the device. */
async function squareOf(file: File): Promise<string> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const pen = canvas.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  // A see-through picture sits on white, whatever the theme.
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, SIDE, SIDE);
  const left = (picture.width - side) / 2;
  const top = (picture.height - side) / 2;
  pen.drawImage(picture, left, top, side, side, 0, 0, SIDE, SIDE);
  picture.close();
  return canvas.toDataURL('image/jpeg', 0.88).split(',')[1]!;
}

/** The photo one gives of oneself, and the faces beside the name of a shared space (spec 119). */
export function PhotoRow() {
  const { viewer, toast } = useConsole();
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function write(path: string, body: () => Promise<object>) {
    setBusy(true);
    try {
      await call('POST', path, await body());
      await router.invalidate();
      toast(m.toast_saved());
    } catch (error) {
      toast(error instanceof DOMException ? m.error_invalid_photo() : failure(error), {
        refused: true,
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="srow">
        <Face className="face big" name={viewer.name ?? viewer.email} src={myPhoto(viewer.photo)} />
        <div className="body">
          <b>{m.photo_title()}</b>
          <small>{m.photo_hint()}</small>
        </div>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void write('/v1/me/photo', async () => ({ photo: await squareOf(file) }));
          }}
        />
        {viewer.photo ? (
          <button
            className="btn sm ghost"
            type="button"
            disabled={busy}
            onClick={() => void write('/v1/me/photo', async () => ({ photo: null }))}
          >
            {m.photo_remove()}
          </button>
        ) : null}
        <button
          className="btn sm"
          type="button"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          {viewer.photo ? m.photo_change() : m.photo_choose()}
        </button>
      </div>
      <div className="srow">
        <div className="body">
          <b>{m.faces_title()}</b>
          <small>{m.faces_hint()}</small>
        </div>
        <button
          className={`sw${viewer.faces ? '' : ' off'}`}
          type="button"
          role="switch"
          aria-checked={viewer.faces}
          aria-label={m.faces_title()}
          disabled={busy}
          onClick={() => void write('/v1/me/faces', async () => ({ on: !viewer.faces }))}
        />
      </div>
    </>
  );
}
