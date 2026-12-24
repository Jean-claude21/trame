import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pieceOf, plainSvg, type Svg } from '@trame/render';

const load = createRequire(import.meta.url);

/** A block as a file can hold it: a picture, or the words that stand for it. */
export async function pictureOf(b: {
  lang: string;
  text: string;
}): Promise<{ svg?: Svg; words: string }> {
  const piece = pieceOf(b.lang);
  const made = await piece?.svg?.(b.text, 'light').catch(() => null);
  return {
    ...(made ? { svg: { ...made, svg: plainSvg(made) } } : {}),
    words: piece?.words(b.text) ?? b.text,
  };
}

let ready: Promise<{ engine: typeof import('@resvg/resvg-wasm'); fonts: Uint8Array[] }> | null =
  null;
/** Loaded at the first picture only; it reads nothing but its own fonts. */
const painter = () =>
  (ready ??= (async () => {
    const engine = await import('@resvg/resvg-wasm');
    await engine.initWasm(await readFile(load.resolve('@resvg/resvg-wasm/index_bg.wasm')));
    const fonts = load('pdfmake/fonts/Roboto.js') as { Roboto: Record<string, string> };
    return {
      engine,
      fonts: await Promise.all(Object.values(fonts.Roboto).map((f) => readFile(f))),
    };
  })());

/** Sharp once printed: twice its size, within what a page can show. */
export async function pngOf(d: Svg): Promise<Uint8Array> {
  const { engine, fonts } = await painter();
  const made = new engine.Resvg(d.svg, {
    fitTo: { mode: 'width', value: Math.round(Math.min(2400, d.width * 2)) },
    background: '#ffffff',
    font: { fontBuffers: fonts, defaultFontFamily: 'Roboto' },
  });
  try {
    return made.render().asPng();
  } finally {
    made.free();
  }
}
