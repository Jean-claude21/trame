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
:root{--c1:#4a50d6;--c2:#f47230;--c3:#00b894;--c4:#f2a600;--c5:#ee7fac;--c6:#008a17;--c7:#257de0;--c8:#ec4647}
.dark{--c1:#5358de;--c2:#e76624;--c3:#00a888;--c4:#d28e05;--c5:#e24d8b;--c6:#0aac23;--c7:#338ced;--c8:#eb6263}
.what{margin:0 0 8px;font-size:12.5px}.plot{display:block;width:100%;height:auto}.plot text{font-size:11px;fill:var(--text-3)}.plot .rule{stroke:var(--b1)}.plot .zero{stroke:var(--text-3)}
.big{margin:0;font-size:28px;font-weight:600;letter-spacing:-.02em}.big small{font-size:13px;font-weight:400;letter-spacing:0;color:var(--text-2)}
.prog{position:relative;height:10px;margin:10px 0;border-radius:2px;background:var(--b1)}.prog i{display:block;height:100%;border-radius:2px;background:var(--c1)}.prog b{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--text)}
.leg{display:flex;flex-wrap:wrap;gap:4px 12px;margin:0 0 8px;font-size:12px;color:var(--text-2)}.leg span{display:flex;align-items:center;gap:6px}.leg i{width:9px;height:9px;border-radius:2px}
.bars{display:grid;grid-template-columns:minmax(80px,30%) 1fr auto;gap:9px 12px;align-items:center;font-size:13px}.bars .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bars .tr i{display:block;height:12px;min-width:2px;border-radius:0 3px 3px 0;background:var(--c1)}
.dg{display:grid;grid-template-rows:repeat(7,auto);grid-template-columns:repeat(26,minmax(0,1fr));grid-auto-flow:column;gap:3px;max-width:480px}.dc{aspect-ratio:1;border-radius:2px;background:var(--b1)}.dc.gone{visibility:hidden}
.dc.l1{background:color-mix(in oklab,var(--c1) 30%,var(--panel))}.dc.l2{background:color-mix(in oklab,var(--c1) 52%,var(--panel))}.dc.l3{background:color-mix(in oklab,var(--c1) 76%,var(--panel))}.dc.l4{background:var(--c1)}
.fh,.fh:hover{display:block;width:100%;min-height:32px;height:auto;padding:0;border:0;background:none;text-align:left;font-size:16px;font-weight:600;color:var(--text);white-space:normal}.lk,.lk:hover{display:inline;min-height:0;height:auto;padding:0;border:0;background:none;color:inherit;font:inherit;text-decoration:underline}
.ft{max-height:7.6em;overflow:hidden;line-height:1.55;margin:4px 0 8px}.ft.cut{-webkit-mask-image:linear-gradient(#000 60%,transparent);mask-image:linear-gradient(#000 60%,transparent)}.ft.all{max-height:none;-webkit-mask-image:none;mask-image:none}.ft p{margin:0 0 .6em;white-space:pre-line}.fd.over .fh,.fd.over .ft{opacity:.6}
.tlr,.tlr:hover{display:grid;grid-template-columns:minmax(120px,34%) 1fr;gap:10px;align-items:center;width:100%;min-height:44px;height:auto;padding:4px 0;border:0;border-top:1px solid var(--b1);background:none;text-align:left;border-radius:0}.tlr:first-child{border-top:0}
.tln{min-width:0}.tln b,.tln small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tln b{font-weight:500;font-size:13.5px}.tln small{font-size:12px;color:var(--text-3)}.tln small.late{color:var(--text)}
.tlt{position:relative;height:28px}.tlt i{position:absolute;display:block}.tlt .now{top:0;bottom:0;width:1px;background:var(--text-3)}.tlt .bar{top:8px;height:12px;min-width:5px;border-radius:3px;background:var(--acc)}.tlt .bar.over{opacity:.4}.tlt .bar.late{background:repeating-linear-gradient(135deg,var(--acc) 0 4px,transparent 4px 7px);box-shadow:inset 0 0 0 1px var(--acc)}
.br{display:flex;align-items:center;gap:4px;min-height:44px;border-top:1px solid var(--b1)}.br[hidden]{display:none}.br:first-child{border-top:0}.br small{white-space:nowrap}
.bo,.bo:hover{flex:none;width:28px;min-height:44px;height:44px;padding:0;border:0;background:none;color:var(--text-2)}.bx{display:grid;place-items:center;flex:none;width:32px;height:44px}.bx input{width:18px;height:18px;margin:0;accent-color:var(--acc)}
.bn,.bn:hover{flex:1;min-width:0;min-height:44px;height:auto;padding:4px;border:0;background:none;text-align:left;font-weight:400;white-space:normal}.br.over .bn{color:var(--text-3);text-decoration:line-through}
.tr0{display:grid;grid-template-columns:minmax(80px,1fr) repeat(7,38px) minmax(50px,auto);align-items:center;border-top:1px solid var(--b1)}.tr0:first-child{border-top:0}
.tn{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.5px}.tt{text-align:right;font-size:12.5px;color:var(--text-2);white-space:nowrap}
.td0{display:grid;justify-items:center;font-size:11px;color:var(--text-3)}.td0 b{font-weight:500}.td0.now b{background:var(--acc);color:var(--on-acc);border-radius:2px;padding:0 4px}
.tc,.tc:hover{display:grid;place-items:center;width:100%;min-height:44px;height:44px;padding:0;border:0;background:none}.tc i{display:grid;place-items:center;min-width:26px;height:26px;padding:0 2px;border:1.5px solid var(--text-3);border-radius:4px;font-style:normal;font-size:12px;opacity:.75}
.tc.on i{background:var(--acc);border-color:var(--acc);color:var(--on-acc);opacity:1}.tc.open i{border-style:dashed;border-color:var(--acc)}.tc:disabled{opacity:1}.tc:disabled:not(.on):not(.open) i{opacity:.28}
@media (max-width:480px){.tr0{grid-template-columns:repeat(7,1fr) 0;padding-top:6px}.tn{grid-column:1/6}.tt{grid-column:6/9;grid-row:1}.tr0:first-child .tn,.tr0:first-child .tt{display:none}.tc{grid-row:2}}
details{margin-top:8px;font-size:12.5px}summary{color:var(--text-2);cursor:pointer}.still tr,.tbl.still tr:hover{cursor:default;background:none}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.col{border:1px solid var(--b1);border-radius:4px;overflow:hidden}.cn{display:flex;gap:8px;align-items:baseline;margin:0;padding:8px 10px;font-weight:600;background:var(--bg);border-bottom:1px solid var(--b1)}.cn small{font-weight:400;color:var(--text-3)}
.cf{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 10px;padding:5px 10px;font-size:13px}.cf small{color:var(--text-3)}.cf .opt{flex-basis:100%}.cf.gone span{text-decoration:line-through;color:var(--text-3)}.cf.new span{color:var(--acc);font-weight:550}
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
function made(d,app){
  const g=d.drawn;app.replaceChildren(head((g&&g.title)||t('screen_structure'),d.state==='proposed'?t('screen_waiting'):''));
  if(g){const s=el('div','sec cols');
    for(const c of g.collections){const b=el('div','col');const h=el('p','cn',c.name);if(c.mark==='changed')h.append(el('small',null,t('screen_mark_changed')));b.append(h);
      for(const f of c.fields){const r=el('div','cf'+(f.mark==='gone'?' gone':f.mark&&c.mark==='changed'?' new':''));r.append(el('span',null,f.label));
        r.append(el('small',null,f.kind==='link'?'→ '+(f.to||''):t('screen_kind_'+f.kind)+(f.to?' · '+f.to:'')));
        if(f.options)r.append(el('small','opt',f.options.join(' · ')));b.append(r);}
      s.append(b);}
    app.append(s);
    if(g.views&&g.views.length)app.append(el('p','sec mute',t('screen_views')+' : '+g.views.map((v)=>v.name).join(', ')));}
  const a=el('div','sec acts');
  if(d.state==='proposed'&&d.canDecide){const yes=el('button','pri',t('screen_accept'));const no=el('button',null,t('screen_refuse'));
    const go=async(answer)=>{yes.disabled=no.disabled=true;const r=await call('decide',{space:d.space,change:d.change,answer});result(a,r.ok?{ok:true,text:t('screen_done_'+(r.data.state||answer))}:r);if(!r.ok)yes.disabled=no.disabled=false;};
    yes.onclick=()=>go('accept');no.onclick=()=>go('refuse');a.append(yes,no);}
  a.append(linkButton(d.link));app.append(a);resize();
}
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
const NS='http://www.w3.org/2000/svg';
const sv=(tag,o,text)=>{const e=document.createElementNS(NS,tag);for(const k in o)e.setAttribute(k,o[k]);if(text!=null)e.textContent=text;return e;};
const hue=(l,i)=>l.folded?'var(--text-3)':'var(--c'+(i%8+1)+')';
function name(l,short){if(l.folded)return t('screen_others',{n:l.folded});const v=l.value;if(v==null)return t('screen_none');if(typeof v==='boolean')return t(v?'screen_yes':'screen_no');if(!l.by)return String(v);
  const s=new Date(v+'T00:00:00Z');const f=(o)=>s.toLocaleDateString(lang,Object.assign({timeZone:'UTC'},o));
  if(l.by==='year')return v.slice(0,4);if(l.by==='quarter')return (lang==='fr'?'T':'Q')+(Math.floor((+v.slice(5,7)-1)/3)+1)+' '+v.slice(0,4);
  if(l.by==='month')return f(short?{month:'short'}:{month:'long',year:'numeric'});return f(short?{day:'numeric',month:'short'}:{day:'numeric',month:'short',year:'numeric'});}
function plot(c){
  const W=Math.max(260,Math.min(720,document.documentElement.clientWidth-28)),H=210,B=22,T=16,line=c.form==='line',many=c.series.length>0;
  const sum=(p,s)=>p.parts.reduce((a,x)=>a+Math[s](0,x.n||0),0);
  const vals=c.points.flatMap((p)=>!many?[p.n||0]:line?p.parts.map((x)=>x.n||0):[sum(p,'max'),sum(p,'min')]);
  const lo=Math.min(0,...vals),hi=Math.max(0,...vals)||1,raw=(hi-lo)/3,pw=Math.pow(10,Math.floor(Math.log10(raw))),u=[1,2,2.5,5,10].map((k)=>k*pw).find((k)=>k>=raw-1e-9);
  const a=Math.floor(lo/u+1e-9)*u,z=Math.ceil(hi/u-1e-9)*u;const say=(n)=>new Intl.NumberFormat(lang,z>=10000?{notation:'compact'}:{}).format(n);
  const L=Math.max(say(a).length,say(z).length)*7+10,b=(W-L-4)/c.points.length,y=(n)=>T+(z-n)/(z-a)*(H-T-B),x=(i)=>L+b*(i+.5);
  const g=sv('svg',{viewBox:'0 0 '+W+' '+H,class:'plot',role:'img','aria-label':c.title});
  for(let n=a;n<=z+u/1e3;n+=u){g.append(sv('line',{x1:L,x2:W,y1:y(n),y2:y(n),class:Math.abs(n)<u/1e3?'zero':'rule'}),sv('text',{x:L-7,y:y(n)+4,'text-anchor':'end'},say(Number(n.toPrecision(12)))));}
  const every=Math.max(1,Math.ceil(54/b));
  if(line)(many?c.series:[{}]).forEach((s,k)=>{let d='',pen=false,last=null;c.points.forEach((p,i)=>{const n=many?p.parts[k].n:p.n;if(n==null){pen=false;return;}d+=(pen?'L':'M')+x(i)+','+y(n);pen=true;last=[x(i),y(n)];});g.append(sv('path',{d,fill:'none',stroke:hue(s,k),'stroke-width':2,'stroke-linejoin':'round'}));if(last)g.append(sv('circle',{cx:last[0],cy:last[1],r:4,fill:hue(s,k)}));});
  c.points.forEach((p,i)=>{
    if(!line){let up=0,dn=0;const w=Math.max(2,Math.min(24,b*.66));(many?p.parts:[p]).forEach((q,k)=>{const n=q.n||0;if(!n)return;const f=n>0?up:dn;if(n>0)up+=n;else dn+=n;const gap=f?2:0;g.append(sv('rect',{x:x(i)-w/2,width:w,y:n>0?y(f+n):y(f)+gap,height:Math.max(1,Math.abs(y(f)-y(f+n))-gap),rx:1.5,fill:many?hue(c.series[k],k):'var(--c1)'}));});}
    if(i%every===0)g.append(sv('text',{x:x(i),y:H-5,'text-anchor':'middle'},name(p.label,true).slice(0,Math.max(4,Math.floor(b*every/6.5)))));
    const hit=sv('rect',{x:x(i)-b/2,y:0,width:b,height:H,fill:'transparent'});hit.append(sv('title',{},name(p.label)+' : '+fmt(p.cell)));g.append(hit);});
  return g;}
function days(c){const box=el('div','dg');const by={};let top=0;for(const p of c.points){by[p.label.value]=p;top=Math.max(top,p.n||0);}
  const s=new Date(c.span.from+'T00:00:00Z').getTime();const now=new Date().toISOString().slice(0,10);
  for(let i=0;i<182;i++){const d=new Date(s+i*864e5).toISOString().slice(0,10);const p=by[d];const e=el('span','dc l'+(p?Math.max(1,Math.ceil((p.n||0)/(top||1)*4)):0)+(d>now?' gone':''));e.title=day(d)+' : '+(p?fmt(p.cell):0);box.append(e);}return box;}
function chart(c,alone){
  const s=el('div','sec');const what=c.op==='count'?t('screen_count_label'):t('screen_op_'+c.op)+' · '+c.field;
  if(!alone)s.append(el('b',null,c.title));s.append(el('p','mute what',what));
  if(c.currencies.length){s.append(el('p','mute',t('screen_currencies',{list:c.currencies.join(', ')})));return s;}
  if(c.form==='figure'||c.form==='progress'){const big=el('p','big',fmt(c.total));if(c.target)big.append(el('small',null,' '+t('screen_target',{v:fmt(c.target)})));s.append(big);
    if(c.target){const bar=el('div','prog');const i=el('i');i.style.width=Math.max(0,Math.min(1,c.share))*100+'%';bar.append(i);if(c.pace!=null&&c.share<1){const k=el('b');k.style.left=c.pace*100+'%';bar.append(k);}s.append(bar);if(c.expected&&c.share<1)s.append(el('p','mute',t('screen_pace',{v:fmt(c.expected)})));}
    if(c.previous)s.append(el('p','mute',t('screen_before',{v:fmt(c.previous)})));return s;}
  if(!c.points.length){s.append(el('p','mute',t('screen_empty')));return s;}
  if(c.series.length>1){const l=el('p','leg');c.series.forEach((x,i)=>{const k=el('span');const d=el('i');d.style.background=hue(x,i);k.append(d,name(x));l.append(k);});s.append(l);}
  if(c.form==='bars'){const top=Math.max(...c.points.map((p)=>Math.abs(p.n||0)))||1;const u=el('div','bars');for(const p of c.points){const tr=el('span','tr');const i=el('i');i.style.width=Math.abs(p.n||0)/top*100+'%';if(p.label.folded)i.style.background='var(--text-3)';tr.append(i);u.append(el('span','nm',name(p.label)),tr,el('span','v',fmt(p.cell)));}s.append(u);}
  else s.append(c.form==='days'?days(c):plot(c));
  if(c.undated)s.append(el('p','mute',t('screen_undated',{n:c.undated})));if(c.before)s.append(el('p','mute',t('screen_earlier',{n:c.before})));
  if(c.form!=='bars'){const de=el('details');de.append(el('summary',null,t('screen_figures')));const tb=el('table','tbl still');if(c.series.length){const h=el('tr');h.append(el('th'));for(const x of c.series)h.append(el('th',null,name(x)));h.append(el('th',null,t('screen_total')));tb.append(h);}
    for(const p of c.points){const r=el('tr');r.append(el('td',null,name(p.label)));for(const q of p.parts)r.append(el('td',null,fmt(q.cell)));r.append(el('td',null,fmt(p.cell)));tb.append(r);}const w=el('div','wrap');w.append(tb);de.append(w);de.ontoggle=resize;s.append(de);}
  return s;}
function tracker(d){
  const box=el('div','sec');const g=el('div','tk');const wd=(x)=>new Date(x+'T00:00:00Z').toLocaleDateString(lang,{weekday:'short',timeZone:'UTC'});
  if(!d.rows.length)box.append(el('p','mute',t('screen_empty')));
  const hr=el('div','tr0');hr.append(el('span','tn'));for(const x of d.days){const s=el('span',x===d.today?'td0 now':'td0',wd(x));s.append(el('b',null,String(+x.slice(8))));hr.append(s);}hr.append(el('span','tt'));if(d.rows.length)g.append(hr);
  for(const r of d.rows){const line=el('div','tr0');line.append(el('span','tn',r.title));const tt=el('span','tt');
    const say=()=>{const n=r.cells.filter((c)=>c.done).length;tt.textContent=r.perWeek?t('screen_track',{n,of:r.perWeek}):String(n);};
    r.cells.forEach((c,i)=>{const b=el('button','tc');const x=d.days[i];const k=el('i');b.append(k);
      const draw=()=>{b.className='tc'+(c.done?' on':c.planned?' open':'');k.textContent=c.done?(c.amount!=null?new Intl.NumberFormat(lang).format(c.amount):'✓'):'';b.setAttribute('aria-pressed',String(c.done));b.setAttribute('aria-label',r.title+', '+day(x));b.disabled=c.done||c.planned||!d.canWrite||x>d.today;say();};
      const go=async(n)=>{b.disabled=true;c.done=true;if(n!=null)c.amount=n;draw();
        const res=await call('remember',{space:d.space,ops:[{op:'entry.create',type:d.type,values:Object.assign({},d.tick,{title:r.title,[d.row]:r.value,[d.date]:x},n!=null?{[d.amount.key]:n}:{})}]});
        const waits=res.ok&&res.data.state==='proposed';if(!res.ok||waits){c.done=false;c.amount=null;draw();}
        result(box,res.ok?{ok:true,text:waits?t('screen_proposed'):t('screen_ticked')+' : '+r.title+', '+day(x)}:res);};
      b.onclick=()=>{if(!d.amount)return go();box.querySelector('form')?.remove();const f=el('form','acts');const n=el('input','txt');n.inputMode='decimal';n.placeholder=t('screen_how_much')+' ('+d.amount.label+')';n.setAttribute('aria-label',n.placeholder);const ok=el('button','pri','✓');ok.setAttribute('aria-label',t('screen_ticked'));f.append(el('span','mute',r.title+', '+day(x)),n,ok);
        f.onsubmit=(e)=>{e.preventDefault();const v=n.value.trim();const q=Number(v.replace(',','.'));if(v&&!Number.isFinite(q)){n.focus();return;}f.remove();go(v?q:null);resize();};box.append(f);n.focus();resize();};
      draw();line.append(b);});
    line.append(tt);say();g.append(line);}
  box.append(g);return box;}
function feed(d,app){
  for(const c of d.cards){const s=el('div','sec fd');const m0=el('p','mute',(c.of?c.of+' · ':'')+day(c.day));
    if(/^https?:\\/\\//i.test(c.source)){let h='';try{h=new URL(c.source).hostname.replace(/^www\\./,'');}catch{}if(h){const a=el('button','lk',h);a.onclick=()=>open(c.source);m0.append(' · ',a);}}
    s.append(m0);const h2=el('button','fh',c.title||t('screen_untitled'));h2.onclick=()=>open(c.link);s.append(h2);
    const p=el('div','ft');for(const x of c.text.split(/\\n{2,}/)){const y=x.replace(/^#{1,6}\\s+/gm,'').replace(/\\*\\*(.+?)\\*\\*/g,'$1').replace(/\\[([^\\]]+)\\]\\([^)]+\\)/g,'$1').trim();if(y)p.append(el('p',null,y));}
    if(c.text)s.append(p);const acts=el('div','acts');s.append(acts);
    if(c.tick){const b=el('button',null,'✓ '+c.tick.label);b.onclick=async()=>{b.disabled=true;const r=await call('remember',{space:d.space,ops:[{op:'entry.update',entry:c.id,values:{[c.tick.key]:c.tick.value}}]});const waits=r.ok&&r.data.state==='proposed';if(!r.ok)b.disabled=false;else if(!waits)s.classList.add('over');result(s,r.ok?{ok:true,text:t(waits?'screen_proposed':'screen_done_now')}:r);};acts.append(b);}
    app.append(s);
    if(p.scrollHeight>p.clientHeight+4){p.classList.add('cut');const b=el('button',null,t('screen_more'));b.onclick=()=>{const on=p.classList.toggle('all');b.textContent=t(on?'screen_less':'screen_more');resize();};acts.prepend(b);}
    if(!acts.childNodes.length)acts.remove();}
}
function tree(d,app){
  const s=el('div','sec tree');const shut=new Set();const lines=[];
  const draw=()=>{let hide=99;for(const {r,line,o} of lines){if(r.depth<=hide)hide=99;line.hidden=r.depth>hide;if(hide===99&&shut.has(r.id))hide=r.depth;if(o){o.textContent=shut.has(r.id)?'▸':'▾';o.setAttribute('aria-expanded',String(!shut.has(r.id)));}}resize();};
  d.rows.forEach((r,i)=>{const line=el('div','br');line.style.paddingLeft=Math.min(r.depth,6)*18+'px';let o=null;
    if(r.count){o=el('button','bo');o.setAttribute('aria-label',r.title);o.onclick=()=>{shut.has(r.id)?shut.delete(r.id):shut.add(r.id);draw();};line.append(o);}else line.append(el('span','bo'));
    const n=el('small','mute');const above=()=>{for(let j=i-1;j>=0;j--)if(d.rows[j].depth<r.depth)return lines[j];return null;};
    const say=()=>{n.textContent=r.count?(r.ready==null?String(r.count):t('screen_done',{done:r.ready,n:r.count})):'';};
    if(d.box){const l=el('label','bx');const b=el('input');b.type='checkbox';b.checked=r.over;b.setAttribute('aria-label',d.box.label+', '+r.title);
      b.onchange=async()=>{const on=b.checked;b.disabled=true;const res=await call('remember',{space:d.space,ops:[{op:'entry.update',entry:r.id,values:{[d.box.key]:on}}]});b.disabled=false;const waits=res.ok&&res.data.state==='proposed';
        if(!res.ok||waits)b.checked=!on;else{r.over=on;line.classList.toggle('over',on);const a=above();if(a){a.r.ready+=on?1:-1;a.say();}}result(s,res.ok?{ok:true,text:t(waits?'screen_proposed':'screen_done_now')}:res);};l.append(b);line.append(l);}
    if(r.over)line.classList.add('over');const b=el('button','bn',r.title||t('screen_untitled'));b.onclick=()=>open(r.link);say();line.append(b,n);s.append(line);lines.push({r,line,o,say});});
  app.append(s);draw();
}
function timeline(d,app){
  const s=el('div','sec tl');const pc=(x)=>(x*100).toFixed(3)+'%';const total=(Date.parse(d.range.to)-Date.parse(d.range.from))/864e5+1;
  const short=(x)=>new Date(x+'T00:00:00Z').toLocaleDateString(lang,{day:'numeric',month:'short',timeZone:'UTC'});
  for(const b of d.bars){const r=el('button','tlr');const n=el('span','tln');n.append(el('b',null,b.title||t('screen_untitled')),el('small',b.late?'late':null,(b.from===b.to?short(b.from):short(b.from)+' – '+short(b.to))+(b.late?' · '+t('screen_late'):'')));
    const k=el('span','tlt');const w=el('i','now');w.style.left=pc(d.now);const x=el('i','bar'+(b.over?' over':b.late?' late':''));x.style.left=pc(b.left);x.style.width=pc(Math.max(b.width,1/total));k.append(w,x);r.append(n,k);r.onclick=()=>open(b.link);s.append(r);}
  const f=el('p','mute',short(d.range.from)+' – '+day(d.range.to)+(d.undated?' · '+t('screen_undated',{n:d.undated}):''));s.append(f);app.append(s);
}
function render(d){
  const app=document.getElementById('app');
  if(d.kind==='structure')return made(d,app);
  if(d.kind==='feed'||d.kind==='timeline'||d.kind==='tree'){app.replaceChildren(head(d.title,t('screen_count',{n:d.total})));if(d.total)({feed,timeline,tree})[d.kind](d,app);else{const s=el('div','sec');s.append(el('p','mute',t('screen_empty')));app.append(s);}const a=el('div','sec acts');a.append(linkButton(d.link));app.append(a);resize();return;}
  if(d.kind==='tracker'){app.replaceChildren(head(d.title,t('screen_week_of',{d:day(d.days[0])})));app.append(tracker(d));const a=el('div','sec acts');a.append(linkButton(d.link));app.append(a);resize();return;}
  if(d.kind==='charts'){app.replaceChildren(head(d.title));for(const c of d.charts)app.append(chart(c,d.charts.length===1));const a=el('div','sec acts');a.append(linkButton(d.link));app.append(a);resize();return;}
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
