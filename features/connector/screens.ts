import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

/**
 * Trame's screens in the chat (spec 013, MCP Apps): HTML resources the assistant shows in a
 * sandboxed frame. They read the tool's `structuredContent`, follow the host's theme and language,
 * and send the person's click back as a tool call (`decide`, `upload`). Nothing loaded from outside,
 * no token: the host relays every call. Structure taken from Pono v3.
 */
export const SCREEN_MIME = 'text/html;profile=mcp-app';
export const SHOW_SCREEN = 'ui://trame/show';
export const DECIDE_SCREEN = 'ui://trame/decide';
export const DROP_SCREEN = 'ui://trame/drop';

const require = createRequire(import.meta.url);
const messages = (locale: 'fr' | 'en'): Record<string, string> => {
  const all = JSON.parse(
    readFileSync(require.resolve(`@trame/i18n/messages/${locale}.json`), 'utf8'),
  ) as Record<string, string>;
  return Object.fromEntries(Object.entries(all).filter(([key]) => key.startsWith('screen_')));
};
/** The screens' texts, from the same messages as the console (French and English). */
const TEXTS = JSON.stringify({ fr: messages('fr'), en: messages('en') }).replace(/</g, '\\u003c');

const STYLE = `
:root{--bg:#f3f3f1;--panel:#fcfcfb;--text:#2b2a27;--text-2:#55534e;--text-3:#6b6964;--b1:rgba(0,0,0,.09);--acc:#4a50d6;--on-acc:#fff;--green:#1f7a45;--red:#b8402c;--orange:#a8601a;color-scheme:light}
:root.dark{--bg:#1a1a1c;--panel:#222224;--text:#f4f4f5;--text-2:#a8a8ae;--text-3:#94949a;--b1:rgba(255,255,255,.08);--acc:#5358de;--on-acc:#fff;--green:#4cb67a;--red:#e07a64;--orange:#e0a040;color-scheme:dark}
*{box-sizing:border-box}html,body{margin:0}
body{font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--text);background:var(--panel)}
.top{display:flex;align-items:baseline;gap:10px;padding:12px 14px;border-bottom:1px solid var(--b1)}
.top b{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.top small{color:var(--text-3);font-size:12.5px;white-space:nowrap}
.sec{padding:12px 14px;border-bottom:1px solid var(--b1)}.sec:last-child{border-bottom:0}
.mute{color:var(--text-3);font-size:13px;margin:0}
dl{display:grid;grid-template-columns:minmax(90px,34%) 1fr;gap:6px 12px;margin:0;font-size:13px}
dt{color:var(--text-3)}dd{margin:0;min-width:0;overflow-wrap:anywhere}
.how{display:block;font-size:11.5px;color:var(--text-3)}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th{text-align:left;font-weight:550;color:var(--text-3);font-size:12px;padding:6px 8px;border-bottom:1px solid var(--b1);white-space:nowrap}
.tbl td{padding:7px 8px;border-bottom:1px solid var(--b1);max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tbl tr:last-child td{border-bottom:0}.tbl tbody tr{cursor:pointer}.tbl tbody tr:hover{background:var(--bg)}
.tbl .grp,.tbl tbody .grp:hover{background:var(--bg);cursor:default}.tbl .grp td{font-weight:600;font-size:12px;color:var(--text-2)}
.wrap{overflow-x:auto}
.ch{display:grid;gap:6px}.ch b{font-weight:600}.ch p{margin:0;font-size:13px;color:var(--text-2)}
.ops{margin:0;padding-left:18px;font-size:13px;color:var(--text-2)}
.acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px}
button,select{font:inherit;font-size:13px;font-weight:550;min-height:34px;padding:0 14px;border:1px solid var(--b1);border-radius:3px;background:var(--panel);color:var(--text);cursor:pointer}
button.pri{background:var(--acc);border-color:var(--acc);color:var(--on-acc)}
button:disabled{opacity:.5;cursor:default}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.drop{display:grid;gap:10px}
.zone{display:grid;place-items:center;gap:4px;min-height:110px;padding:14px;border:1px dashed var(--text-3);border-radius:4px;background:var(--bg);text-align:center;cursor:pointer;font-size:13px;color:var(--text-2)}
.zone.on{border-color:var(--acc);color:var(--text)}
.zone input{position:absolute;width:1px;height:1px;opacity:0}
label{font-size:12px;color:var(--text-3);display:grid;gap:4px}
.res{font-size:13px;margin:6px 0 0;white-space:pre-wrap}.res.ok{color:var(--green)}.res.bad{color:var(--red)}
.lk{display:flex;align-items:baseline;gap:8px;margin:0 0 4px;font-size:13px}.lk b{font-weight:600}
.steps{list-style:none;margin:0;padding:0;font-size:13px}.steps li{display:flex;align-items:center;gap:8px;min-height:34px;border-bottom:1px solid var(--b1)}.steps input{width:17px;height:17px;accent-color:var(--acc);margin:0}.steps .over button{color:var(--text-3);text-decoration:line-through}
button.plain{flex:1;min-width:0;border:0;padding:0;background:none;text-align:left;font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.txt{flex:1;min-width:0;height:34px;padding:0 10px;font:inherit;font-size:13px;color:var(--text);background:var(--bg);border:1px solid var(--b1);border-radius:3px}
.files{margin:0;padding-left:18px;font-size:13px}
@media (max-width:420px){dl{grid-template-columns:1fr}dt{margin-top:4px}}
`;

/** The host bridge and the shared helpers, then the screen's own rendering. */
const bridge = (screen: string) => `
const TEXTS=${TEXTS};
let lang='fr',id=0;const pending={};
const t=(k,v)=>{let s=(TEXTS[lang]||TEXTS.fr)[k]||k;for(const [a,b] of Object.entries(v||{}))s=s.split('{'+a+'}').join(String(b));return s;};
const send=(m)=>window.parent.postMessage(Object.assign({jsonrpc:'2.0'},m),'*');
const request=(method,params)=>new Promise((r)=>{const i=++id;pending[i]=r;send({id:i,method,params});});
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const resize=()=>send({method:'ui/notifications/size-changed',params:{width:document.body.scrollWidth,height:document.body.scrollHeight}});
const open=(url)=>request('ui/open-link',{url});
const call=async(name,args)=>{const r=await request('tools/call',{name,arguments:args});const text=(r&&r.content&&r.content[0]&&r.content[0].text)||'';return {ok:!!r&&!r.error&&!r.isError,text:text||(r&&r.error&&r.error.message)||'',data:(r&&r.structuredContent)||{}};};
let current=null;
window.addEventListener('message',(e)=>{const m=e.data;if(!m||m.jsonrpc!=='2.0')return;
  if(m.id&&pending[m.id]){pending[m.id](m.result||{error:m.error});delete pending[m.id];return;}
  if(m.method==='ui/notifications/tool-result'){const d=m.params&&m.params.structuredContent;if(d&&d.screen===${JSON.stringify(screen)}){current=d;render(d);}}
  if(m.method==='ui/notifications/host-context-changed')context(m.params||{});
});
function context(c){if(c.theme)document.documentElement.classList.toggle('dark',c.theme==='dark');const l=String(c.locale||c.language||'').slice(0,2);if(l==='en'||l==='fr'){lang=l;document.documentElement.lang=l;}if(current)render(current);}
const day=(v)=>{const [d,h]=v.split('T');const s=new Date(d+'T00:00:00Z').toLocaleDateString(lang,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});return h?s+' '+h.slice(0,5):s;};
const span=(v)=>{const [a,b]=v.split('/');if(!b)return day(a);return a.slice(0,10)===b.slice(0,10)&&b.includes('T')?day(a)+' – '+b.slice(11,16):day(a)+' – '+day(b);};
const digits=(c)=>c.decimals==null?{}:{minimumFractionDigits:c.decimals,maximumFractionDigits:c.decimals};
const fmt=(c)=>{if(!c)return'';const v=c.value;if(c.kind==='checkbox')return t(v===true?'screen_yes':'screen_no');if(v==null)return'';
  if(c.kind==='date'&&typeof v==='string'&&/^\\d{4}-\\d{2}-\\d{2}/.test(v))return span(v);
  if(typeof v==='object'&&v.amount!=null){try{return new Intl.NumberFormat(lang,Object.assign({style:'currency',currency:v.currency},digits(c))).format(Number(v.amount));}catch(e){return v.amount+' '+v.currency;}}
  if(typeof v==='number')return v.toLocaleString(lang,digits(c))+(c.unit?' '+c.unit:c.style==='percent'?' %':'');
  if(Array.isArray(v))return v.join(', ');return typeof v==='object'?'':String(v);};
function head(title,small){const top=el('div','top');top.append(el('b',null,title));if(small)top.append(el('small',null,small));return top;}
function linkButton(url){const b=el('button',null,t('screen_open'));b.onclick=()=>open(url);return b;}
function result(box,r){const p=box.querySelector('.res')||box.appendChild(el('p','res'));p.className='res '+(r.ok?'ok':'bad');p.textContent=r.text;resize();}
request('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'trame-${screen}',version:'1'},appCapabilities:{}}).then((r)=>{context((r&&r.hostContext)||{});send({method:'ui/notifications/initialized',params:{}});});
`;

const showRender = `
function linkedBox(d,g){
  const box=el('div','sec');const count=el('small','mute');const h=el('p','lk');h.append(el('b',null,g.name),count);box.append(h);
  const say=()=>{const n=g.entries.length;count.textContent=g.counts&&g.total===n?t('screen_done',{done:g.entries.filter((e)=>e.done).length,n}):String(g.total);};
  const ul=el('ul','steps');
  const write=async(op)=>{const r=await call('remember',{space:d.space,ops:[op]});result(box,r.ok?{ok:true,text:t(r.data.state==='proposed'?'screen_proposed':'screen_saved')}:r);return r;};
  const row=(e)=>{const li=el('li');
    if(g.box){const c=el('input');c.type='checkbox';c.checked=e.done;c.disabled=!g.canWrite;c.setAttribute('aria-label',e.title||t('screen_untitled'));
      c.onchange=async()=>{c.disabled=true;const r=await write({op:'entry.update',entry:e.id,values:{[g.box]:c.checked}});if(r.ok&&r.data.state!=='proposed')e.done=c.checked;c.checked=e.done;c.disabled=false;li.className=e.done?'over':'';say();};li.append(c);}
    if(e.done)li.className='over';
    const b=el('button','plain',e.title||t('screen_untitled'));b.onclick=()=>open(e.link);li.append(b);return li;};
  for(const e of g.entries.slice().reverse())ul.append(row(e));box.append(ul);say();
  if(g.canWrite&&g.key){const f=el('form','acts');const i=el('input','txt');i.placeholder=t('screen_add_name');i.setAttribute('aria-label',t('screen_add_name'));const b=el('button',null,t('screen_add'));
    f.append(i,b);f.onsubmit=async(ev)=>{ev.preventDefault();const title=i.value.trim();if(!title)return;b.disabled=true;
      const r=await write({op:'entry.create',type:g.type,values:{title,[g.key]:g.multiple?[d.id]:d.id}});b.disabled=false;
      if(r.ok){i.value='';if(r.data.state!=='proposed'){const e={id:r.data.ids[0],title,done:false,link:d.link.split('?')[0]+'?e='+r.data.ids[0]};g.entries.unshift(e);g.total++;ul.append(row(e));say();}}resize();};box.append(f);}
  return box;}
function render(d){
  const app=document.getElementById('app');
  if(d.kind==='entry'){
    app.replaceChildren(head(d.title||t('screen_untitled'),d.where));
    const s=el('div','sec');
    if(d.fields.length){const dl=el('dl');for(const f of d.fields){const dd=el('dd',null,fmt(f));if(f.how){dd.append(el('span','how',t('screen_how_'+f.how)+(f.from?' · '+f.from:'')));}dl.append(el('dt',null,f.label),dd);}s.append(dl);}
    else s.append(el('p','mute',t('screen_empty')));
    app.append(s);
    for(const g of d.linked||[])app.append(linkedBox(d,g));
    if(d.files&&d.files.length){const f=el('div','sec');f.append(el('p','mute',t('screen_files')));const ul=el('ul','files');for(const x of d.files)ul.append(el('li',null,x.name));f.append(ul);app.append(f);}
    const a=el('div','sec acts');if(d.deleted)a.append(el('p','mute',t('screen_deleted')));a.append(linkButton(d.link));app.append(a);
  } else {
    app.replaceChildren(head(d.title,t('screen_count',{n:d.total})));
    const s=el('div','sec wrap');
    if(!d.rows.length){s.append(el('p','mute',t('screen_empty')));}
    else{const tb=el('table','tbl');const h=el('tr');for(const c of [t('screen_title')].concat(d.columns))h.append(el('th',null,c));const th=el('thead');th.append(h);const body=el('tbody');
      let last;for(const r of d.rows){if(r.group&&JSON.stringify(r.group)!==last){last=JSON.stringify(r.group);const g=el('tr','grp');const td=el('td',null,r.group.value==null?t(r.group.kind==='date'?'screen_no_date':'screen_none'):fmt(r.group));td.colSpan=d.columns.length+1;g.append(td);body.append(g);}const tr=el('tr');tr.tabIndex=0;tr.append(el('td',null,r.title||t('screen_untitled')));for(const c of r.cells)tr.append(el('td',null,fmt(c)));tr.onclick=()=>open(r.link);tr.onkeydown=(e)=>{if(e.key==='Enter')open(r.link);};body.append(tr);}
      tb.append(th,body);s.append(tb);}
    app.append(s);
  }
  resize();
}
`;

const decideRender = `
function render(d){
  const app=document.getElementById('app');app.replaceChildren(head(t('screen_waiting'),d.space.name));
  if(!d.changes.length){const s=el('div','sec');s.append(el('p','mute',t('screen_nothing_waiting')));app.append(s);resize();return;}
  for(const c of d.changes){
    const box=el('div','sec ch');const who=el('p');who.append(el('b',null,c.who));if(c.said)who.append(' · « '+c.said+' »');box.append(who);
    const ul=el('ul','ops');for(const o of c.ops)ul.append(el('li',null,t('screen_op_'+o.op.replace('.','_'))+(o.label?' « '+o.label+' »':'')));box.append(ul);
    if(d.canDecide){const acts=el('div','acts');const yes=el('button','pri',t('screen_accept'));const no=el('button',null,t('screen_refuse'));
      const go=async(answer)=>{yes.disabled=no.disabled=true;const r=await call('decide',{space:d.space.id,change:c.id,answer});result(box,r.ok?{ok:true,text:t('screen_done_'+(r.data.state||answer))}:r);if(!r.ok)yes.disabled=no.disabled=false;};
      yes.onclick=()=>go('accept');no.onclick=()=>go('refuse');acts.append(yes,no);box.append(acts);}
    app.append(box);
  }
  if(!d.canDecide){const s=el('div','sec');s.append(el('p','mute',t('screen_cannot_decide')));app.append(s);}
  resize();
}
`;

const dropRender = `
function render(d){
  const app=document.getElementById('app');app.replaceChildren(head(t('screen_drop_title'),d.space.name));
  const s=el('div','sec drop');
  const zone=el('label','zone');const input=el('input');input.type='file';const hint=el('span',null,t('screen_drop_hint'));zone.append(input,hint);
  const pick=el('label',null,t('screen_drop_app'));const sel=el('select');sel.append(el('option',null,t('screen_drop_no_app')));sel.options[0].value='';
  for(const a of d.apps){const o=el('option',null,a.name);o.value=a.id;sel.append(o);}pick.append(sel);
  const go=el('button','pri',t('screen_drop_send'));go.disabled=true;
  input.onchange=()=>{const f=input.files[0];hint.textContent=f?f.name:t('screen_drop_hint');zone.classList.toggle('on',!!f);go.disabled=!f;resize();};
  zone.ondragover=(e)=>{e.preventDefault();zone.classList.add('on');};
  zone.ondrop=(e)=>{e.preventDefault();if(e.dataTransfer.files[0]){input.files=e.dataTransfer.files;input.onchange();}};
  go.onclick=async()=>{const f=input.files[0];if(!f)return;if(f.size>d.max){result(s,{ok:false,text:t('screen_drop_too_big')});return;}
    go.disabled=true;go.textContent=t('screen_drop_sending');
    const base64=await new Promise((r)=>{const fr=new FileReader();fr.onload=()=>r(String(fr.result).split(',')[1]||'');fr.readAsDataURL(f);});
    const res=await call('upload',{space:d.space.id,name:f.name,mime:f.type||'application/octet-stream',base64,...(sel.value?{app:sel.value}:{})});
    go.textContent=t('screen_drop_send');go.disabled=false;result(s,res.ok&&res.data.state?{ok:true,text:t('screen_drop_'+res.data.state,{name:res.data.name||f.name})}:res);};
  s.append(zone);if(d.apps.length)s.append(pick);s.append(go);app.append(s);resize();
}
`;

const RENDERS = { show: showRender, decide: decideRender, drop: dropRender } as const;

function page(screen: keyof typeof RENDERS): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${STYLE}</style></head><body><div id="app"><p class="sec mute" id="wait"></p></div><script>${bridge(screen)}${RENDERS[screen]}document.getElementById('wait').textContent=t('screen_loading');</script></body></html>`;
}

/** The screens as MCP resources: nothing loaded from outside, no frame. */
export function screenResources() {
  const meta = () => ({
    ui: {
      csp: { frameDomains: [], resourceDomains: [], connectDomains: [] },
      prefersBorder: true,
    },
  });
  return (
    [
      [SHOW_SCREEN, 'Trame: show', 'show'],
      [DECIDE_SCREEN, 'Trame: decide', 'decide'],
      [DROP_SCREEN, 'Trame: drop a file', 'drop'],
    ] as const
  ).map(([uri, name, screen]) => ({
    uri,
    name,
    mimeType: SCREEN_MIME,
    text: page(screen),
    _meta: meta(),
  }));
}
