import type { Piece } from './pieces.ts';
import { hash, safeSvg, type Look } from './svg.ts';

/** Trame's own colours: quiet boxes, one accent, soft tints when a drawing needs several. */
const PALETTE: Record<Look, { on: string; box: string; soft: string; line: string; words: string; edge: string; accent: string; tints: string[] }> = {
  light: {
    on: '#ffffff', box: '#f6f6f4', soft: '#fbfbfa', line: '#6b6b66', words: '#1f1f1c', edge: '#c9c9c4', accent: '#4a50d6',
    tints: ['#e9eafb', '#e2f3ec', '#fdeee4', '#fbf1d9', '#fbe7ee', '#e3effb', '#e6f2e3', '#efe9f8'],
  },
  dark: {
    on: '#17171a', box: '#222226', soft: '#1c1c20', line: '#9a9aa2', words: '#f0f0f2', edge: '#4a4a52', accent: '#8a8ff0',
    tints: ['#2b2d52', '#1d3b34', '#46301f', '#40361a', '#44293a', '#20364f', '#253c24', '#372d4a'],
  },
}; // prettier-ignore

const look = (l: Look) => {
  const p = PALETTE[l];
  const scale = Object.fromEntries(
    Array.from({ length: 12 }, (_, i) => p.tints[i % p.tints.length]!).flatMap((c, i) => [
      [`cScale${i}`, c],
      [`cScaleLabel${i}`, p.words],
      [`cScaleInv${i}`, p.edge],
      [`pie${i + 1}`, c],
      [`fillType${i}`, c],
      [`git${i}`, c],
      [`gitBranchLabel${i}`, p.words],
    ]),
  );
  return {
    theme: 'base' as const,
    // An error is ours to show: never a drawing of an error.
    suppressErrorRendering: true,
    securityLevel: 'strict' as const,
    // Who speaks is said once, on top; days are short enough to stand side by side.
    sequence: { mirrorActors: false, height: 44 },
    gantt: { axisFormat: '%d/%m' },
    themeVariables: {
      darkMode: l === 'dark',
      fontSize: '14px',
      rowOdd: p.on,
      rowEven: p.soft,
      erMarkerFill: p.on,
      background: p.on,
      primaryColor: p.box,
      primaryBorderColor: p.edge,
      primaryTextColor: p.words,
      secondaryColor: p.tints[0]!,
      tertiaryColor: p.soft,
      lineColor: p.line,
      textColor: p.words,
      titleColor: p.words,
      nodeTextColor: p.words,
      edgeLabelBackground: p.on,
      flowchartEdgeLabelColor: p.words,
      clusterBkg: p.soft,
      clusterBorder: p.edge,
      noteBkgColor: p.tints[3]!,
      noteBorderColor: p.edge,
      noteTextColor: p.words,
      sectionBkgColor: p.soft,
      altSectionBkgColor: p.on,
      sectionBkgColor2: p.soft,
      taskBkgColor: p.tints[0]!,
      taskBorderColor: p.edge,
      taskTextColor: p.words,
      taskTextDarkColor: p.words,
      taskTextOutsideColor: p.words,
      activeTaskBkgColor: p.tints[5]!,
      activeTaskBorderColor: p.accent,
      doneTaskBkgColor: p.tints[1]!,
      doneTaskBorderColor: p.edge,
      critBkgColor: p.tints[4]!,
      critBorderColor: p.edge,
      gridColor: p.edge,
      todayLineColor: p.accent,
      ...scale,
    },
  };
};

/** Where quotes would be read aloud as part of the words, they go: only boxes need them. */
const unquoted = (source: string): string => {
  const kind = /^\s*(sequenceDiagram|gantt|timeline|mindmap|journey)\b/m.exec(source)?.[1];
  if (!kind) return source;
  if (kind === 'mindmap') return source.replace(/^(\s*)"([^"()[\]{}]+)"\s*$/gm, '$1$2');
  if (kind === 'sequenceDiagram')
    return source.replace(/(\bas\s+|:\s*|\b(?:participant|actor)\s+)"([^"]*)"\s*$/gm, '$1$2');
  return source
    .replace(/^(\s*(?:title\s+|section\s+)?)"([^":]*)"/gm, '$1$2')
    .replace(/(:\s*)"([^"]*)"/g, '$1$2');
};

/** Diagrams, by the text many tools share: https://mermaid.js.org. Drawn without a browser. */
export const mermaid: Piece = {
  lang: 'mermaid',
  tell: 'a diagram, as a ```mermaid block: flowchart (LR or TD) for how things follow or are linked, sequenceDiagram for exchanges, gantt or timeline for time, mindmap for ideas, erDiagram, stateDiagram-v2, classDiagram… Every label in double quotes ("Loyer (euros)"), 1 to 6 words, a <br/> for a second line; each arrow says what it means (A -->|"reçoit"| B); at most some 20 boxes; no axisFormat, no colours, no click, no picture, no init line.',
  async svg(written, l, room) {
    const source = unquoted(written);
    const { default: engine } = await import('mermaid');
    const made = await engine.render(`d${hash(source + l)}`, source, {
      config: look(l),
      // Days cannot be squeezed: a calendar keeps the room to write them.
      ...(room ? { availableWidth: /^\s*gantt\b/m.test(source) ? Math.max(room, 620) : room } : {}),
    });
    if (!safeSvg(made.svg)) throw new Error('No picture, link or outside address in a diagram.');
    // The words of an arrow stand on it, without a box around them.
    const svg = made.svg.replace(
      /(<g class="edgeLabel"[^>]*><rect[^>]*?) stroke="[^"]*"/g,
      '$1 stroke="none"',
    );
    return { ...made, svg };
  },
  words: (source) => source,
};
