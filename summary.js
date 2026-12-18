/* ============================================================
   Resumen descargable (HTML bilingüe autocontenido para imprimir o guardar como PDF).
   ============================================================ */
import {R} from "./engine.js";
import {LANG,T,rn,M,otherLang,inLang,G,teamName,winText} from "./i18n.js";

const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const arr=v=>!v?[]:Array.isArray(v)?v.filter(x=>x!=null):Object.keys(v).sort((a,b)=>a-b).map(k=>v[k]);

export function chronDoc({code,players,reveal,winner,chron}){
  const L1=LANG,L2=otherLang(),two=f=>[f(),inLang(L2,f)];
  const bi=(f,tag='span')=>{const [a,b]=two(f);return `<${tag} class="o">${esc(a)}</${tag}>${b&&b!==a?`<${tag} class="t" lang="${L2}">${esc(b)}</${tag}>`:''}`};
  const date=new Date(),fdate=d=>d.toLocaleDateString(LANG==='en'?'en-US':'es-PY',{day:'numeric',month:'long',year:'numeric'});
  const TEAMC={aldea:'al',lobos:'lo',solo:'so',neutral:'so'};
  const rows=players.map(x=>{
    const r=reveal[x.id]||x.role,rr=R[r];
    const st=x.alive?bi(()=>T('Sobrevivió')):bi(()=>T(G('eliminado','eliminada',x.g||'')));
    return `<tr class="${x.alive?'':'dead'}"><td class="nm">${esc(x.name)}<span class="st2">${st}</span></td><td>${rr?bi(()=>rn(r,x.g)):'—'}</td><td>${rr?`<span class="team ${TEAMC[rr.team]||'so'}">${bi(()=>teamName(rr.team))}</span>`:''}</td><td class="st">${st}</td></tr>`;
  }).join('');
  const g=[];arr(chron).forEach(e=>{const k=JSON.stringify(e.h);if(!g.length||g[g.length-1].k!==k)g.push({k,h:e.h,t:[]});g[g.length-1].t.push(e.t)});
  const ico=h=>({deal:'🃏',night:'🌙',day:'☀️',end:'🏆'})[h&&h.p]||'•';
  const chronHtml=g.map(x=>`<section class="blk ${x.h&&x.h.p||''}"><h3><span class="ic" aria-hidden="true">${ico(x.h)}</span>${bi(()=>M(x.h))}</h3><ol>${x.t.map(t=>`<li>${bi(()=>M(t))}</li>`).join('')}</ol></section>`).join('');
  const title=T('Resumen de la partida');
  return `<!doctype html><html lang="${L1}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · ${esc(T('Sala {c}',{c:code}))}</title>
<style>
:root{--bg:#f6f1e7;--paper:#fffdf8;--ink:#2a2420;--mut:#7a6e63;--line:#e4dccd;--ac:#9a6b1f;--al:#2f7a55;--lo:#a8342c;--so:#6b4fa0}
@media (prefers-color-scheme:dark){:root{--bg:#14161d;--paper:#1c1f28;--ink:#ece6da;--mut:#a29a8c;--line:#2e3240;--ac:#e0b45c;--al:#6cc79a;--lo:#ef7a6f;--so:#b49cf0}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:32px 16px 48px}
.card{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:22px 24px;margin:0 0 18px}
header{text-align:center;padding:28px 24px}
.eyebrow{margin:0;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--ac);font-weight:700}
h1,h2,h3{font-family:Georgia,"Times New Roman",serif;font-weight:600;line-height:1.2}
h1{margin:6px 0 2px;font-size:34px}
h2{margin:0 0 14px;font-size:22px}
h3{margin:0 0 8px;font-size:18px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.meta{margin:10px 0 0;color:var(--mut);font-size:14px}
.o{display:block}.t{display:block;color:var(--mut);font-style:italic;font-size:.88em;margin-top:1px}
h1 .t,h2 .t,h3 .t{font-family:system-ui,sans-serif;font-size:14px;font-weight:500}
h3 .o,h3 .t{display:inline}
.win{display:flex;gap:16px;align-items:center;border-color:var(--ac);border-width:2px}
.win .tro{font-size:40px;line-height:1}
.win h2{margin:0;font-size:24px}
table{width:100%;border-collapse:collapse;font-size:15px}
th{text-align:left;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);font-weight:600;padding:0 8px 8px;border-bottom:1px solid var(--line)}
td{padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}
tr:last-child td{border-bottom:0}
.nm{font-weight:700}
tr.dead .nm{color:var(--mut);text-decoration:line-through;text-decoration-thickness:1px}
.team{display:inline-block;padding:2px 10px;border-radius:999px;font-size:13px;font-weight:600;border:1px solid currentColor}
.team .o,.team .t{display:inline}.team .t{font-size:12px;margin-left:5px;opacity:.8}.team .t::before{content:"· "}
.team.al{color:var(--al)}.team.lo{color:var(--lo)}.team.so{color:var(--so)}
.st,.st2{font-size:14px}.st2{display:none;font-weight:400;margin-top:4px}
.st .o::first-letter,.st2 .o::first-letter{text-transform:uppercase}
.blk{padding:14px 0;border-top:1px solid var(--line)}
.blk:first-of-type{border-top:0;padding-top:0}
.blk ol{margin:0;padding-left:22px}
.blk li{margin:6px 0}
.blk.end h3{color:var(--ac)}
footer{text-align:center;color:var(--mut);font-size:13px}
footer a{color:inherit}
@media (max-width:560px){.card{padding:18px 16px}h1{font-size:28px}th:nth-child(3),td:nth-child(3),th:nth-child(4),td:nth-child(4){display:none}.st2{display:block}}
@media print{body{background:#fff;color:#000}main{padding:0}.card{border-color:#ccc;break-inside:avoid}.blk{break-inside:avoid}}
</style></head><body><main>
<header class="card"><p class="eyebrow">Auto-Werewolf</p><h1>${bi(()=>T('Resumen de la partida'))}</h1>
<p class="meta">${esc(T('Sala {c}',{c:code}))} · ${esc(fdate(date))} · ${esc(T('{n} jugadores',{n:players.length}))}</p></header>
<section class="card win"><span class="tro" aria-hidden="true">🏆</span><div><p class="eyebrow">${esc(T('Final de la partida'))}</p><h2>${bi(()=>winText(winner))}</h2></div></section>
<section class="card"><h2>${bi(()=>T('Jugadores y roles'))}</h2><table><thead><tr><th>${esc(T('Jugadores'))}</th><th>${esc(T('Rol'))}</th><th>${esc(T('Bando'))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></section>
${chronHtml?`<section class="card"><h2>${bi(()=>T('Crónica de la partida'))}</h2>${chronHtml}</section>`:''}
<footer><p>${esc(T('Hecho con Auto-Werewolf'))} · <a href="${esc(location.origin+location.pathname)}">${esc(location.host+location.pathname)}</a></p></footer>
</main></body></html>`;
}

export function downloadChron(data){
  const d=new Date(),ymd=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const blob=new Blob([chronDoc(data)],{type:'text/html;charset=utf-8'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=`auto-werewolf-${data.code}-${ymd}.html`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
