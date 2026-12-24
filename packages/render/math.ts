import type { Piece } from './pieces.ts';

const SIGNS: Record<string, string> = {
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', sim: '∼', propto: '∝',
  infty: '∞', sum: '∑', prod: '∏', int: '∫', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', in: '∈', notin: '∉', subset: '⊂', cup: '∪', cap: '∩', emptyset: '∅',
  to: '→', rightarrow: '→', Rightarrow: '⇒', leftarrow: '←', Leftarrow: '⇐', iff: '⇔', leftrightarrow: '↔', implies: '⇒', ldots: '…', dots: '…', cdots: '⋯', quad: ' ', qquad: '  ',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
}; // prettier-ignore
const from = '0123456789+-=()n';
const UP = Object.fromEntries([...from].map((c, i) => [c, [...'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ'][i]!]));
const DOWN = Object.fromEntries([...from].map((c, i) => [c, [...'₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₙ'][i]!]));
const small = (text: string, set: Record<string, string>, sign: string) =>
  [...text].every((c) => set[c])
    ? [...text].map((c) => set[c]).join('')
    : `${sign}${text.length > 1 ? `(${text})` : text}`;
const grouped = (text: string) => (/^[\p{L}\d.,]+$/u.test(text) ? text : `(${text})`);

/** A formula in plain signs, for what cannot set one: x², √(a + b), (a)/(b). */
export function mathWords(tex: string): string {
  const G = '\\{((?:[^{}]|\\{[^{}]*\\})*)\\}';
  let text = tex.replace(/\\(left|right|displaystyle|limits|,|;|!|:)(?![a-zA-Z])/g, '');
  for (let i = 0; i < 6; i++)
    text = text
      .replace(new RegExp(`\\\\[dt]?frac\\s*${G}\\s*${G}`, 'g'), (_, a, b) => `${grouped(a)}/${grouped(b)}`)
      .replace(new RegExp(`\\\\sqrt\\s*${G}`, 'g'), (_, a) => `√${grouped(a)}`)
      .replace(new RegExp(`\\\\(?:text|mathrm|mathbf|operatorname|mathit)\\s*${G}`, 'g'), '$1'); // prettier-ignore
  return text
    .replace(/\\([a-zA-Z]+)/g, (_, name: string) => SIGNS[name] ?? name)
    .replace(new RegExp(`\\^(?:${G}|(.))`, 'gu'), (_, a, b) => small(a ?? b, UP, '^'))
    .replace(new RegExp(`_(?:${G}|(.))`, 'gu'), (_, a, b) => small(a ?? b, DOWN, '_'))
    .replace(/\\\\/g, '\n')
    .replace(/\\([{}%$&#_ ])/g, '$1')
    .replace(/(?<!\\)[{}&]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Formulas, in the writing mathematics uses. */
export const math: Piece = {
  lang: 'math',
  tell: 'a formula in LaTeX, $…$ inside a sentence, $$…$$ on its own line; never for a plain amount of money.',
  async html(source, wide) {
    const { default: katex } = await import('katex');
    // `trust` stays off: a formula opens and loads nothing.
    return katex.renderToString(source, { displayMode: wide, throwOnError: true, output: 'htmlAndMathml', strict: false, maxExpand: 200, maxSize: 20 });
  },
  words: mathWords,
}; // prettier-ignore
