import { randomUUID } from 'node:crypto';
import { AppError } from '@trame/platform';
import { asDocument, fileFormats, Visual, type FileFormat } from '@trame/contracts';
import type { Account } from '@trame/accounts';
import { cleanName, isImage, isPdf, MAX_FILE_BYTES, readFile, wordsOf } from '@trame/files';
import { sheetRows } from '@trame/connector';
import { spaceFor, type AssistantDeps, type Turn } from './application.ts';
import { aiOf, type AiDeps } from './own.ts';
import { MAX_LOOK_BYTES, partOf, RenderInput, type GivenFile } from './domain.ts';
import { Answers, Held } from './held.ts';

/** What a person gave to read, an hour at most: it is filed only when they ask. */
interface Given {
  name: string;
  mime: string;
  bytes: Uint8Array;
  words: string;
  /** Filed, or already said not to be. */
  settled?: boolean;
}
const given = new Held<Given>(150_000_000);
const pictures = new Held<{ bytes: Uint8Array; mime: string }>(60_000_000);
export const answers = new Answers();

const MIMES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
};
const ALL =
  'Give all the text you can read, exactly, keeping tables as tables. Then describe precisely what is seen: what it is, the objects, the places, the people without naming them, the figures of a chart.';

/** Reads by sight a file of the space, for any assistant of the person, within their day (spec 071). */
export async function seeFile(
  deps: AiDeps,
  account: Account,
  file: { name: string; mime: string; bytes: Uint8Array },
): Promise<string | null> {
  const ai = await aiOf(deps, account.id);
  if (!ai.brain || file.bytes.length > MAX_LOOK_BYTES) return null;
  await ai.check();
  const seen = await ai.brain.look({ ...file, question: ALL });
  await ai.pay(seen.cost);
  return seen.text;
}

/** Reads what the person gives, once: its own words, or what is seen in it. */
export async function giveFile(
  deps: AssistantDeps,
  account: Account,
  spaceId: string,
  file: { name: string; mime: string; bytes: Uint8Array },
): Promise<GivenFile> {
  await spaceFor(deps.db, account, spaceId);
  if (!file.bytes.length) throw new AppError('file_empty', 400);
  if (file.bytes.length > MAX_FILE_BYTES)
    throw new AppError('file_too_large', 413, { max: MAX_FILE_BYTES });
  const ai = await aiOf(deps, account.id);
  await ai.check();
  const name = cleanName(file.name);
  const mime =
    file.mime || MIMES[name.split('.').pop()!.toLowerCase()] || 'application/octet-stream';
  let words = await wordsOf(deps.readers ?? {}, name, mime, file.bytes);
  // A photo or a scan has no words of its own: it is looked at.
  if (
    words.trim().length < 20 &&
    (isImage(mime) || isPdf(mime, name)) &&
    ai.brain &&
    file.bytes.length <= MAX_LOOK_BYTES
  )
    try {
      const seen = await ai.brain.look({ bytes: file.bytes, mime, name, question: ALL });
      await ai.pay(seen.cost);
      words = seen.text;
    } catch (error) {
      deps.onError?.(error);
    }
  const id = randomUUID();
  given.put(account.id, id, { name, mime, bytes: file.bytes, words });
  return { id, name, mime, size: file.bytes.length, text: partOf(words, 1) };
}

export const givenFile = (account: Account, id: string) => given.get(account.id, id);

/** Said once, right after an entry is written: the file it came from is not kept by that alone. */
export function notKept(account: Account, here?: Set<string>): string {
  const left = given.of(account.id).filter(([id, f]) => !f.settled && (!here || here.has(id)));
  for (const [, f] of left) f.settled = true;
  return left.length
    ? `NOT FINISHED: the file ${left.map(([id, f]) => `« ${f.name} » (${id})`).join(', ')} is not kept by this entry. Unless they only wanted the entry, call keep_file with it now (« file it », « range-le », « garde-le » mean the file too), then link it if the collection has a file field. Refused: your answer must say that the file itself is not kept, and why.\n\n`
    : '';
}

/** A given file, read again: another part of its words, or a precise question about what is seen. */
export async function lookAtGiven(
  deps: AssistantDeps,
  account: Account,
  id: string,
  ask: { question?: string | undefined; part: number },
): Promise<string | null> {
  const file = given.get(account.id, id);
  if (!file) return null;
  const visible = isImage(file.mime) || isPdf(file.mime, file.name);
  const ai = await aiOf(deps, account.id);
  if (ask.question && visible && ai.brain && file.bytes.length <= MAX_LOOK_BYTES) {
    await ai.check();
    const seen = await ai.brain.look({ ...file, question: ask.question });
    await ai.pay(seen.cost);
    return seen.text;
  }
  return partOf(file.words, ask.part) || 'Nothing in it can be read.';
}

/** Past this, a PDF is some forty pages nobody reads: a spreadsheet does it. */
const PDF_ROWS = 2000;

type Doc = Extract<Visual, { kind: 'document' }>;
/** A title written again at the top of the words is said once. */
export const untitled = (d: Doc): Doc => {
  const [first = '', ...rest] = (d.body ?? '').split('\n');
  const said = first
    .replace(/^#+\s*|\*\*/g, '')
    .trim()
    .toLowerCase();
  return said && said === d.title.toLowerCase() ? { ...d, body: rest.join('\n').trim() } : d;
};

/** The rows a document reads in Trame, as they are now. */
export async function readSheets(
  deps: AssistantDeps,
  turn: Turn,
  d: Doc,
  limit?: number,
): Promise<Doc | { problem: string }> {
  const sheets = [];
  for (const s of d.sheets ?? []) {
    if (!s.from) {
      sheets.push(s);
      continue;
    }
    const read = await sheetRows(deps.connector, turn.account, turn.space.id, s.from);
    if ('problem' in read) return { problem: `sheet ${s.name}: ${read.problem}` };
    sheets.push({
      ...s,
      columns: read.columns,
      rows: limit ? read.rows.slice(0, limit) : read.rows,
      total: read.rows.length,
      ...(read.partial ? { partial: true } : {}),
    });
  }
  return { ...d, ...(sheets.length ? { sheets } : {}) };
}

const fileName = (title: string, format: FileFormat) =>
  `${
    title
      // eslint-disable-next-line no-control-regex
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .trim()
      .slice(0, 80) || 'Trame'
  }.${format}`;

/** A drawing as a file: its rows are read again, all of them, when it is made. */
export async function makeFile(
  deps: AssistantDeps,
  turn: Turn,
  visual: Visual,
  asked?: FileFormat,
): Promise<{ name: string; mime: string; bytes: Uint8Array }> {
  const d = asDocument(visual, 'Trame');
  if (!d || !deps.office) throw new AppError('not_a_document', 409);
  const formats = fileFormats(d);
  const format = asked ?? formats[0]!;
  if (!formats.includes(format)) throw new AppError('format_refused', 409, { formats });
  const whole = await readSheets(deps, turn, d);
  if ('problem' in whole) throw new AppError('sheet_unreadable', 409, whole);
  if (format === 'pdf' && (whole.sheets ?? []).reduce((n, s) => n + s.rows.length, 0) > PDF_ROWS)
    throw new AppError('too_long_for_pdf', 409, { most: PDF_ROWS });
  const french = turn.account.locale === 'fr';
  // A file that stops before the end says so in the file.
  for (const s of whole.sheets ?? [])
    if (s.partial)
      s.rows.push([french ? `Seulement les ${s.rows.length} premières lignes` : `Only the first ${s.rows.length} rows`]); // prettier-ignore
  return { name: fileName(d.title, format), ...(await deps.office(whole, format, { french })) };
}
export async function renderFile(
  deps: AssistantDeps,
  account: Account,
  spaceId: string,
  input: unknown,
) {
  const parsed = RenderInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_document', 400);
  const space = await spaceFor(deps.db, account, spaceId);
  const turn: Turn = { account, space, via: 'chat', timeZone: 'UTC' };
  return makeFile(deps, turn, parsed.data.visual, parsed.data.format);
}

const sealedFor = (account: Account) => `picture:${account.id}`;
async function fetchPicture(deps: AssistantDeps, account: Account, address: string) {
  const known = pictures.get(account.id, address);
  if (known) return known;
  const got = await deps.picture?.(address).catch(() => null);
  if (got) pictures.put(account.id, address, got);
  return got ?? null;
}

/** Pictures to show: files of the space, or addresses that really came from outside, sealed here. */
export async function sealPictures(
  deps: AssistantDeps,
  turn: Turn,
  meant: Record<string, unknown>,
  before: Visual | undefined,
): Promise<{ visual: Record<string, unknown>; left: string[] }> {
  const { account, space } = turn;
  const vault = deps.tools.vault;
  const asked = (Array.isArray(meant.images) ? meant.images : []).slice(0, 12) as unknown[];
  const known = (address: unknown): address is string =>
    typeof address === 'string' && answers.holds(account.id, address, turn.said);
  const done = await Promise.all(
    asked.map(async (raw, i): Promise<Record<string, unknown> | string> => {
      const one = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const said = one.caption ? { caption: one.caption } : {};
      if (one.same !== undefined) {
        const kept = before?.kind === 'images' ? before.images[Number(one.same) - 1] : undefined;
        return kept ? { ...kept, ...said } : `${i + 1}: no such picture in that drawing`;
      }
      if (one.file) {
        try {
          const { file } = await readFile(deps.db, account, space.id, String(one.file));
          return isImage(file.mime)
            ? { file: file.id, source: file.name, ...said }
            : `${i + 1}: this file is not a picture`;
        } catch {
          return `${i + 1}: no such file in this space`;
        }
      }
      if (!known(one.url))
        return `${i + 1}: this address did not come word for word from a tool or from the person`;
      if (!vault) return `${i + 1}: not available here`;
      if (!(await fetchPicture(deps, account, one.url)))
        return `${i + 1}: this address gives no picture`;
      // Said by the address itself, never by the AI: a source cannot be dressed up.
      const page = known(one.page) ? one.page : undefined;
      return {
        sealed: vault.seal(one.url, sealedFor(account)),
        source: new URL(page ?? one.url).hostname.replace(/^www\./, ''),
        ...(page ? { page } : {}),
        ...said,
      };
    }),
  );
  return {
    visual: { ...meant, images: done.filter((d) => typeof d !== 'string') },
    left: done.filter((d) => typeof d === 'string'),
  };
}

export async function openPicture(deps: AssistantDeps, account: Account, sealed: string) {
  let address: string;
  try {
    address = deps.tools.vault!.open(sealed, sealedFor(account));
  } catch {
    throw new AppError('picture_not_found', 404);
  }
  const got = await fetchPicture(deps, account, address);
  if (!got) throw new AppError('picture_not_found', 404);
  return got;
}
