import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { doneOption, type Look } from '@trame/contracts';
import { mapPage } from '@trame/adapter-maps';
import { plain } from '@trame/render';
import { fileUrl } from '@/shared/data/api.ts';
import {
  isImage,
  type Field,
  type FileItem,
  type OptionColor,
  type Value,
} from '@/shared/data/shapes.ts';
import { filesOf } from '@/shared/words/files.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Mark, wornByOptions } from '@/shared/words/looks.tsx';
import { formatValue, isNumeric } from '@/shared/words/format.ts';
import { siteOf } from '@/shared/words/links.ts';
import * as m from '@/paraglide/messages.js';

const isAmount = (v: unknown): v is { amount: string } =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && 'amount' in v;

type ChoiceField = Extract<Field, { kind: 'choice' }>;
/** Colours given in turn to options nobody coloured; red is left out: it warns. */
const TURN: OptionColor[] = ['blue', 'violet', 'orange', 'gray'];
/** The colour of an option: its own, green for the one that means done, else its turn. */
export function optionColor(field: ChoiceField, option: string): OptionColor {
  if (field.colors) return field.colors[option] ?? 'gray';
  if (doneOption(field) === option) return 'green';
  const at = field.options.indexOf(option);
  return at < 0 ? 'gray' : TURN[at % TURN.length]!;
}

/** An option: its picture when it says what a thing is, else its colour. */
function OptionView({
  field,
  option,
  look,
}: Readonly<{ field: ChoiceField; option: string; look: Look | undefined }>) {
  // Among pictures, one that has none shows its first letter: the column stays even.
  const worn = look && {
    icon: look.icons[0],
    letter: option[0]?.toUpperCase(),
    hue: look.hue ?? 277,
  };
  return (
    <span className={`vopt c-${optionColor(field, option)}${worn ? ' drawn' : ''}`}>
      {worn ? <Mark worn={worn} size="small" /> : null}
      {option}
    </span>
  );
}

/** Where a short text opens, by its format, and what it reads as; a web address reads as its site. */
function opening(format: string | undefined, text: string): { href: string; reads: string } | null {
  if (format === 'email') return { href: `mailto:${text}`, reads: text };
  if (format === 'phone') return { href: `tel:${text.replace(/[^\d+]/g, '')}`, reads: text };
  if (format === 'place') return { href: mapPage(text), reads: text };
  const site = format === 'url' ? siteOf(text) : null;
  return site ? { href: site.href, reads: site.name } : null;
}

const SHOWN_FILES = 3;
/** Files in small (spec 087): a picture is seen, another file says its name; a click opens it. */
function FilesValue({ files, flat }: Readonly<{ files: FileItem[]; flat: boolean }>) {
  const { space } = useConsole();
  const navigate = useNavigate();
  const inside = (file: FileItem): ReactNode =>
    isImage(file.mime) && !file.missingSince ? (
      <img src={fileUrl(space, file)} alt={file.name} loading="lazy" />
    ) : (
      <>
        <Icon name="i-file" />
        <span>{file.name}</span>
      </>
    );
  return (
    <span className="val-files">
      {files.slice(0, SHOWN_FILES).map((file) =>
        flat ? (
          <span key={file.id} className="val-file">
            {inside(file)}
          </span>
        ) : (
          <button
            key={file.id}
            type="button"
            className="val-file"
            aria-label={m.file_enlarge({ name: file.name })}
            title={file.name}
            onClick={(e) => {
              e.stopPropagation();
              void navigate({
                to: '.',
                search: (p: Record<string, unknown>) => ({ ...p, f: file.id, e: undefined }),
              });
            }}
          >
            {inside(file)}
          </button>
        ),
      )}
      {files.length > SHOWN_FILES ? (
        <small className="muted">{m.files_more({ count: files.length - SHOWN_FILES })}</small>
      ) : null}
    </span>
  );
}

/**
 * One value as the field's display settings say (specs 029, 087), in a table cell, a card or a sheet:
 * files in small, addresses to open, a tick, a bar, a coloured sign, coloured options. The stored
 * value is never changed. `flat`: inside a card that is itself a button, nothing else is to click.
 */
export function ValueView({
  field,
  value,
  flat = false,
}: Readonly<{ field: Field; value: Value | undefined; flat?: boolean }>) {
  const { structure, files } = useConsole();
  const text = formatValue(field, value, structure.people);
  if (field.kind === 'file') {
    const known = filesOf(value, files);
    return known.length ? <FilesValue files={known} flat={flat} /> : <span>{text}</span>;
  }
  if (field.kind === 'checkbox')
    return (
      <span className={value === true ? 'val-box on' : 'val-box'} role="img" aria-label={text}>
        {value === true ? <Icon name="i-check" /> : null}
      </span>
    );
  if (field.kind === 'text' && field.long && typeof value === 'string')
    return <span className="val-long">{plain(value.slice(0, 800))}</span>;
  if (field.kind === 'text' && typeof value === 'string') {
    const to = opening(field.format, value);
    if (to && flat) return <span className="val-site">{to.reads}</span>;
    if (to)
      return (
        <a
          className="val-link"
          href={to.href}
          title={field.format === 'place' ? m.place_open({ place: value }) : value}
          onClick={(e) => e.stopPropagation()}
          {...(/^https?:/.test(to.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {to.reads}
        </a>
      );
  }
  if (field.kind === 'choice' && value !== undefined) {
    const list = Array.isArray(value) ? (value as string[]) : [String(value)];
    const looks = wornByOptions(field, structure.looks);
    return (
      <span className="val-opts">
        {list.map((o) => (
          <OptionView key={o} field={field} option={o} look={looks?.[o]} />
        ))}
      </span>
    );
  }
  const style = 'style' in field ? field.style : undefined;
  if (style === 'bar' && typeof value === 'number') {
    const max = ('max' in field && field.max) || 100;
    const share = Math.max(0, Math.min(1, value / max));
    return (
      <span className="val-bar" title={text}>
        <span className="bar" aria-hidden="true">
          <i style={{ width: `${share * 100}%` }} />
        </span>
        <span className="num">{text}</span>
      </span>
    );
  }
  const signed = 'signed' in field && field.signed;
  if (signed && isAmount(value)) {
    const n = Number(value.amount);
    return <span className={`num ${n < 0 ? 'neg' : n > 0 ? 'pos' : ''}`}>{text}</span>;
  }
  // Dates written out in words read as text, not as figures.
  const words = 'display' in field && (field.display === 'long' || field.display === 'relative');
  return <span className={isNumeric(field) && !words ? 'num' : ''}>{text}</span>;
}
