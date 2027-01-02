import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { fileUrl } from '@/shared/data/api.ts';
import { isImage, type FileItem } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';

/**
 * A file shown in its sheet (spec 035): an image, a PDF, a sound or a video, straight from the
 * original. What the browser cannot show keeps its name; « Ouvrir » is always below.
 */
export function FilePreview({ file }: Readonly<{ file: FileItem }>) {
  const { space } = useConsole();
  const [failed, setFailed] = useState(false);
  // A phone's browser often has no PDF viewer: known once the page runs.
  const [pdf, setPdf] = useState(false);
  useEffect(() => setPdf(navigator.pdfViewerEnabled), []);
  useEffect(() => setFailed(false), [file.sha256]);
  const url = fileUrl(space, file);
  const fail = () => setFailed(true);
  if (!file.missingSince && !failed) {
    if (isImage(file.mime))
      return (
        <div className="filepv show">
          <img className="filepv-img" src={url} alt={file.name} onError={fail} />
        </div>
      );
    if (file.mime === 'application/pdf' && pdf)
      return <iframe className="filepv-pdf" src={url} title={file.name} loading="lazy" />;
    if (file.mime.startsWith('video/'))
      return (
        <video
          className="filepv-video"
          src={url}
          controls
          playsInline
          preload="metadata"
          aria-label={file.name}
          onError={fail}
        />
      );
    if (file.mime.startsWith('audio/'))
      return (
        <audio
          className="filepv-audio"
          src={url}
          controls
          preload="metadata"
          aria-label={file.name}
          onError={fail}
        />
      );
  }
  return (
    <div className="filepv">
      <Icon name="i-file" />
      <span>{file.name}</span>
      {failed ? <small className="muted">{m.files_no_preview()}</small> : null}
    </div>
  );
}
