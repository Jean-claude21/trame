import type { Piece } from './pieces.ts';
import type { Look } from './svg.ts';

const MOST = 60_000;
/** What a page may not hold: what fetches, opens or frames something, or a script left elsewhere. */
const TAGS = /<\s*(iframe|frame|object|embed|link|meta|base|portal|form)\b/i;
const OUTSIDE =
  /\b(?:src|srcset|href|action|poster|data)\s*=\s*["']?\s*(?!["']?(?:#|data:))[^\s"'>]/i;
const REACHES =
  /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|localStorage|sessionStorage|indexedDB|RTCPeerConnection|WebTransport)\b|\bdocument\s*\.\s*cookie\b|\bimport\s*\(/;

/** The rules a page lives by, written in it: nothing loaded, sent or kept. */
const RULES =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; webrtc 'block'";

/**
 * Run before the page's own code: takes away what the rules above do not cover, follows the colours
 * of Trame, says its height, and gives it `trame.say`. `parent` hears nothing else from it.
 */
const FIRST = `(()=>{const up=parent,tell=(m)=>up.postMessage(m,'*');
for(const k of ['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','WebTransport','open'])try{Object.defineProperty(window,k,{value:undefined,writable:false,configurable:false})}catch{}
new MutationObserver((all)=>{for(const m of all)for(const n of m.addedNodes)if(n.querySelectorAll)for(const f of [n,...n.querySelectorAll('*')])if(/^(I?FRAME|OBJECT|EMBED|LINK|BASE)$/.test(f.tagName))f.remove()}).observe(document,{childList:true,subtree:true});
addEventListener('click',(e)=>{const a=e.target.closest&&e.target.closest('a[href]');if(a&&!a.getAttribute('href').startsWith('#'))e.preventDefault()},true);
addEventListener('message',(e)=>{if(e.source!==up||!e.data||!e.data.colours)return;const r=document.documentElement;r.style.colorScheme=e.data.look;for(const[k,v]of Object.entries(e.data.colours))r.style.setProperty(k,v)});
Object.defineProperty(window,'trame',{value:Object.freeze({say:(text)=>tell({say:String(text)})})});
addEventListener('DOMContentLoaded',()=>{const size=()=>tell({height:Math.ceil(document.body.getBoundingClientRect().height)});new ResizeObserver(size).observe(document.body);size()})})()`;

/** Trame's look, so that a page needs to write only what is its own. */
const STYLE = `*{box-sizing:border-box}html{overflow:hidden auto;background:transparent;color:var(--text);font:14px/1.5 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-text-size-adjust:100%}
body{margin:0;padding:2px;overflow-x:auto;scrollbar-width:thin;display:flow-root;overflow-wrap:anywhere}h1,h2,h3{font-weight:600;letter-spacing:-.02em;line-height:1.3;margin:0 0 10px}h1{font-size:18px}h2{font-size:16px}h3{font-size:14px}p{margin:0 0 10px}
button,input,select,textarea{font:inherit;color:inherit}button{min-height:36px;padding:0 12px;border:1px solid var(--line);border-radius:3px;background:var(--card);font-weight:550;cursor:pointer}button:hover{background:var(--soft)}button.main{background:var(--accent);border-color:var(--accent);color:#fff}
input:not([type=range],[type=checkbox],[type=radio]),select,textarea{min-height:36px;max-width:100%;padding:0 10px;border:1px solid var(--line);border-radius:3px;background:var(--card)}textarea{padding:8px 10px}input{accent-color:var(--accent)}input[type=range]{width:100%;margin:0;height:28px}select option{background:var(--card)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}label{display:block;color:var(--text-2)}output,td,th{font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse}td,th{padding:7px 10px;border-bottom:1px solid var(--line);text-align:left}svg{max-width:100%}
label>input,label>select{display:block;margin-top:4px}label>output{float:right;color:var(--text);font-weight:550}.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:14px 22px;margin-bottom:14px}.box{margin-bottom:14px;padding:12px 14px;border:1px solid var(--line);border-radius:4px}.box>:last-child,.cols>*>:last-child{margin-bottom:0}.big{margin-bottom:12px;font-size:26px;font-weight:500;letter-spacing:-.03em;line-height:1.25;font-variant-numeric:tabular-nums}
@media (pointer:coarse){button,input:not([type=range],[type=checkbox],[type=radio]),select{min-height:44px}}@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;

/** Names of the colours a page may use; the console gives each its value. */
export const PAGE_COLOURS = ['--text', '--text-2', '--card', '--soft', '--line', '--accent', '--accent-text', '--good', '--bad', '--c1', '--c2', '--c3', '--c4'] as const; // prettier-ignore
export type PageColours = Record<(typeof PAGE_COLOURS)[number], string>;

/** The page whole, as its frame opens it, or as a file of its own. */
export function framed(source: string, look: Look, colours: PageColours): string {
  const vars = PAGE_COLOURS.map((k) => `${k}:${colours[k]}`).join(';');
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RULES}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{color-scheme:${look};${vars}}${STYLE}</style><script>${FIRST}</script></head><body>${source}</body></html>`;
}

const scripts = (source: string) =>
  [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map((m) => ({
    kind: m[1]!,
    code: m[2]!,
  }));

/** A small page that answers to the hand, in a frame that reaches nothing. */
export const page: Piece = {
  lang: 'page',
  tell: `a small interactive page, as a \`\`\`page block, only when moving something is the answer (a simulator, a comparison one sets, a layout nothing above can give) or when they ask for one: « a simulator », « a calculator », « that I can set, adjust, play with » is a page at once, filled with likely values to change, never a form of questions first; never for words, a table, a diagram or a chart. Write the inside of <body> alone: HTML, one <style> if needed, one <script> with no library. It has no network, no storage and no data but what you write in it. Trame already styles text, buttons (class="main" for the one that counts), inputs and tables; class="cols" sets its children side by side when there is room, class="box" frames a part, class="big" is the figure that counts: put the result first, then its settings as <label>Name <output></output><input type="range"></label>, the value in its output; no inline margins. For anything else, use these colours, light and dark follow: ${PAGE_COLOURS.map((c) => `var(${c})`).join(', ')}. It must hold in 320 px of width. A button may call trame.say("a sentence") to propose it in their field; nothing else leaves the page.`,
  frame: true,
  async check(source) {
    if (source.length > MOST) throw new Error('Too long for a small page.');
    const tag = TAGS.exec(source);
    if (tag) throw new Error(`<${tag[1]!.toLowerCase()}> is not allowed in a page.`);
    const all = scripts(source);
    const still = source.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');
    if (all.some((s) => /\b(src|type\s*=\s*["']?module)\b/i.test(s.kind)) || OUTSIDE.test(still))
      throw new Error('A page loads nothing and links to nothing outside: write it all inside.');
    for (const { code } of all) {
      const reach = REACHES.exec(code);
      if (reach)
        throw new Error(`${reach[0]} does not work here: a page has no network and no storage.`);
      // Read, never run: only its writing is checked.
      new Function(code);
    }
  },
  words: (source) =>
    source
      .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<\/(p|div|h\d|li|tr|label|section|button|td|th)\s*>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/[ \t]*\n\s*/g, '\n')
      .trim(),
};
