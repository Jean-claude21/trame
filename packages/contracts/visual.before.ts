/**
 * Shapes drawn before spec 057, as they are kept in old conversations: each is now a document in
 * Markdown, a diagram being Mermaid. Read once, here; nothing else knows them.
 */
type Old = Record<string, unknown>;
const list = (v: unknown): Old[] => (Array.isArray(v) ? (v as Old[]) : []);
const words = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const cell = (v: unknown) =>
  words(v)
    .replace(/\|/g, '\\|')
    .replace(/\s*\n\s*/g, '<br>');
const label = (v: unknown) =>
  words(v)
    .replace(/"/g, '”')
    .replace(/\s*\n\s*/g, ' ');
const table = (columns: unknown[], rows: unknown[][]) =>
  [columns, columns.map(() => '---'), ...rows]
    .map((r) => `| ${r.map(cell).join(' | ')} |`)
    .join('\n');
const FILL: Old = { blue: '#e3effb', green: '#e2f3ec', orange: '#fdeee4', red: '#fbe7ee', violet: '#efe9f8', gray: '#efefed' }; // prettier-ignore

const BODY: Record<string, (d: Old) => string> = {
  text: (d) => words(d.body),
  table: (d) =>
    table(
      list(d.columns),
      list(d.rows).map((r) => r as unknown as unknown[]),
    ),
  figures: (d) =>
    list(d.figures)
      .map(
        (f) =>
          `- **${words(f.value)}** ${words(f.label)}${f.detail ? ` : ${words(f.detail)}` : ''}`,
      )
      .join('\n'),
  options: (d) =>
    list(d.options)
      .map((o) =>
        [
          `### ${words(o.label)}${o.chosen ? ' ✓' : ''}`,
          ...list(o.good).map((g) => `- **+** ${words(g)}`),
          ...list(o.bad).map((b) => `- **−** ${words(b)}`),
        ].join('\n'),
      )
      .join('\n\n'),
  steps: (d) =>
    list(d.steps)
      .map(
        (s, i) =>
          `${i + 1}. **${words(s.label)}**${s.state === 'done' ? ' ✓' : s.state === 'now' ? ' ←' : ''}${s.detail ? `\n   ${words(s.detail)}` : ''}`,
      )
      .join('\n'),
  diagram: (d) => {
    // Names of the model's own may be anything: boxes are numbered.
    const at = new Map(list(d.nodes).map((n, i) => [words(n.id), `n${i}`]));
    const nodes = new Map(list(d.nodes).map((n) => [words(n.id), n]));
    return [
      '```mermaid',
      `flowchart ${d.direction === 'right' ? 'LR' : 'TD'}`,
      ...[...nodes].map(
        ([id, n]) =>
          `  ${at.get(id)}["${label(n.label)}${n.detail ? `<br/>${label(n.detail)}` : ''}"]`,
      ),
      ...list(d.links).flatMap((l) => {
        const [from, to] = [at.get(words(l.from)), at.get(words(l.to))];
        return from && to ? [`  ${from} -->${l.label ? `|"${label(l.label)}"|` : ''} ${to}`] : [];
      }),
      ...[...nodes].flatMap(([id, n]) =>
        FILL[words(n.tone)]
          ? [`  style ${at.get(id)} fill:${words(FILL[words(n.tone)])},color:#1f1f1c`]
          : [],
      ),
      '```',
    ].join('\n');
  },
};

export function modern(raw: unknown): unknown {
  const d = raw as Old | null;
  const body = d && typeof d === 'object' ? BODY[words(d.kind)] : undefined;
  return body && Object.hasOwn(BODY, words(d!.kind))
    ? { kind: 'document', title: words(d!.title), body: body(d!) }
    : raw;
}
