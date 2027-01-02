/**
 * A skill as a SKILL.md file (spec 024): a front matter with its name and when to use it, then the
 * Markdown that says how. The same file any assistant that reads skills understands.
 */
export interface SkillText {
  name: string;
  description: string;
  body: string;
  category: string;
}

const quote = (value: string) =>
  /^[\w À-ÿ'’,.()/-]*$/u.test(value) && !/^\s|\s$/.test(value) ? value : JSON.stringify(value);

/** The SKILL.md of a skill. */
export function skillFile(skill: SkillText): string {
  return [
    '---',
    `name: ${quote(skill.name)}`,
    `description: ${quote(skill.description.replace(/\s*\n\s*/g, ' '))}`,
    ...(skill.category ? [`category: ${quote(skill.category)}`] : []),
    '---',
    '',
    skill.body.trim(),
    '',
  ].join('\n');
}

const unquote = (value: string) => {
  const v = value.trim();
  if (v.startsWith('"') && v.endsWith('"')) {
    try {
      return JSON.parse(v) as string;
    } catch {
      return v.slice(1, -1);
    }
  }
  return v.startsWith("'") && v.endsWith("'") ? v.slice(1, -1).replace(/''/g, "'") : v;
};

/**
 * A skill read from a SKILL.md (or any Markdown): the front matter gives its name and description;
 * without one, the first heading names it. `fallback` names it when nothing else does.
 */
export function readSkillFile(text: string, fallback = ''): SkillText {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const front = /^---\n([\s\S]*?)\n---\n?/.exec(source);
  const meta: Record<string, string> = {};
  let body = source;
  if (front) {
    body = source.slice(front[0].length);
    let key = '';
    for (const line of front[1]!.split('\n')) {
      const pair = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
      if (pair) {
        key = pair[1]!.toLowerCase();
        meta[key] = /^[>|][-+]?$/.test(pair[2]!) ? '' : unquote(pair[2]!);
      } else if (key && /^\s+\S/.test(line)) {
        // A folded or indented value goes on with its next lines.
        meta[key] = `${meta[key] ? `${meta[key]} ` : ''}${line.trim()}`;
      }
    }
  }
  const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
  return {
    name: (meta.name || heading || fallback).slice(0, 80),
    description: (meta.description ?? '').slice(0, 400),
    body: body.trim(),
    category: (meta.category ?? '').slice(0, 40).trim(),
  };
}
