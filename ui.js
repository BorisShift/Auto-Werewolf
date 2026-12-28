/* ============================================================
   Componentes visuales compartidos (mesa, proyector y celulares).
   ============================================================ */
import {db,ref,set,update} from "./firebase.js";
import {R,encodeDeck,minPlayers} from "./engine.js";
import {LANG,T,RT,rn,M,Min,otherLang,inLang,mk,G,teamName} from "./i18n.js";
import {AMB} from "./audio.js";
import {say} from "./speech.js";
import {downloadChron as dlSummary} from "./summary.js";
import {APP,SIM,$,esc,sleep,nap,on,arr,put,ls,nm,shownName,emb,spOf,myG,buzz,ping,hooks} from "./state.js";

/* Íconos de línea (SVG, heredan el color del texto). */
export const IC={
  moon:'<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  users:'<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3.5"/><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.6a3.5 3.5 0 0 1 0 6.8"/>',
  vol:'<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  mute:'<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 5M21 9l-5 5"/>',
  exit:'<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  eyeoff:'<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3 3.9M6.6 6.6A16.6 16.6 0 0 0 2.5 12S6 19 12 19a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  cards:'<rect x="4" y="3" width="12" height="16" rx="2"/><path d="M8 21h10a2 2 0 0 0 2-2V7"/>',
  trophy:'<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  download:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  repeat:'<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  wifi:'<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0"/><circle cx="12" cy="19.5" r=".6"/>',
  pause:'<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  play:'<polygon points="6,4 20,12 6,20"/>',
  max:'<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  min:'<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
  sliders:'<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  layers:'<path d="M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>',
  mic:'<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8"/>',
  tv:'<rect x="2" y="5" width="20" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  skull:'<circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><path d="M8 20v-2a2 2 0 0 1-2-2v-3a6 6 0 1 1 12 0v3a2 2 0 0 1-2 2v2"/><path d="M10 20v-2M14 20v-2"/>',
  vote:'<path d="m9 12 2 2 4-4"/><path d="M5 7c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2v12H5V7z"/><path d="M22 19H2"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  chat:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  bell:'<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  link:'<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  bulb:'<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2v.3h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z"/>'
};
export const ic=k=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[k]||''}</svg>`;
/* Paleta curada de 12 tonos distintos: mismo color en todos los dispositivos según el nombre (sin depender del rol). */
const AV_HUES=[8,28,46,98,152,178,206,232,266,294,326,350];
const avHue=n=>{const s=String(n||'').split(' · ')[0].trim().toLowerCase();let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return AV_HUES[h%AV_HUES.length]};
export const av=n=>`<span class="av" style="--ah:${avHue(n)}">${esc((n||'?').trim().charAt(0).toUpperCase())}</span>`;
export const phase=(k,t,sub='',o={})=>`<div class="ph${o.cls?' '+o.cls:''}"><span class="phi${o.br?' br':''}">${ic(k)}</span><h1>${t}</h1>${sub}</div>`;
export const chip=(t,c='')=>`<span class="chip ${c}">${av(t)}${esc(t)}</span>`;
export const tiles=c=>`<div class="code">${[...c].map(x=>`<b>${x}</b>`).join('')}</div>`;
export const langSw=(cls='')=>`<div class="lang ${cls}" role="group" aria-label="Idioma / Language">${[['es','Español'],['en','English']].map(([k,l])=>`<button type="button" data-lang="${k}" aria-pressed="${LANG===k}">${l}</button>`).join('')}</div>`;
export const bilSw=()=>`<label class="bil"><input type="checkbox" data-bil${APP.BIL?' checked':''}><span>${T('Mostrar debajo la traducción al {l}',{l:T(otherLang()==='en'?'inglés':'español')})}</span></label>`;
export const genSw=(lbl=true)=>`<div class="gsw">${lbl?`<span>${T('El narrador me nombra como')}</span>`:''}<div class="lang l sm" role="group" aria-label="${T('El narrador me nombra como')}">${[['m','Jugador'],['f','Jugadora']].map(([k,l])=>`<button type="button" data-g="${k}" aria-pressed="${myG()===k}">${T(l)}</button>`).join('')}</div><button type="button" class="more" data-gq>${T('¿Qué cambia?')}</button></div>`;
export const msgP=(x,c='')=>{const a=M(x);if(!a)return '';return `<p class="msg${c}">${esc(a)}</p>${APP.BIL?`<p class="msg tr${c}" lang="${otherLang()}">${esc(Min(x,otherLang()))}</p>`:''}`};
export const trS=x=>APP.BIL&&x?`<span class="trs" lang="${otherLang()}">${esc(Min(x,otherLang()))}</span>`:'';
export const staticText=()=>{const o=document.getElementById('off');if(o)o.innerHTML=`<span>${T('Sin conexión.')}</span> ${T('Reconectando… No cierres la app.')}`};

export function pickGender(k){
  const g=myG()===k?'':k;APP.GEN=g;try{localStorage.setItem('aw-trato',g)}catch(e){}
  document.querySelectorAll('button[data-g]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.g===g)));
  if(APP.code&&!APP.isHost&&APP.PL[APP.me]&&APP.S?.phase==='lobby')set(ref(db,`rooms/${APP.code}/players/${APP.me}/g`),g||null).catch(()=>{});
}
export function genderSheet(){
  const el=document.getElementById('sheet');
  el.innerHTML=`<div class="pane" role="dialog" aria-modal="true" aria-labelledby="gqT"><h2 id="gqT">${T('Jugador o jugadora')}</h2>
    <p class="lead">${T('Elegí si querés que el narrador y la app te traten como jugador o como jugadora durante la partida.')}</p>
    <ul><li>${T('En español cambia la terminación de algunas palabras y el nombre del rol: «Luján fue eliminada», «Fuiste eliminada», «Estás enamorada de…», «Luján era Cazadora».')}</li>
    <li>${T('En inglés cambia el pronombre: «She was the Hunter. She has 30 seconds to choose…» en lugar de «They were…».')}</li>
    <li>${T('Si no elegís ninguno, en español se usa la forma masculina y en inglés, «they».')}</li></ul>
    <p class="sub">${T('Solo cambia cómo se narra: no afecta tu rol ni el juego. Lo podés cambiar en la sala de espera, antes de que empiece la partida.')}</p>
    <button class="btn" id="shx">${T('Entendido')}</button></div>`;
  el.hidden=false;
  const kd=e=>{if(e.key==='Escape')close()};
  const close=()=>{el.hidden=true;el.innerHTML='';document.removeEventListener('keydown',kd)};
  document.addEventListener('keydown',kd);el.onclick=e=>{if(e.target===el)close()};
  on('shx',close);document.getElementById('shx').focus();
}

export const rolesTable=()=>`<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('cards')}</span><h2>${T('Roles de la partida')}</h2></span></div>${ls().map(x=>{const r=RT(APP.REV[x.id]);return `<div class="rowl"><span class="rl-p"${x.alive?'':' style="opacity:.55"'}>${av(x.name)}<span>${esc(x.name)}${x.alive?'':` <span class="tag">${T(G('eliminado','eliminada',x.g||''))}</span>`}</span></span><b>${r?`${emb(APP.REV[x.id],'sm')} ${esc(rn(APP.REV[x.id],x.g))}`:'…'}</b></div>`}).join('')}</div>`;
export const endMsg=()=>APP.S.msg?msgP(APP.S.msg,' c'):'';

export function openCard(v){
  APP.card=v;APP.cardAt=Date.now();clearTimeout(APP.cardT);
  if(v)APP.cardT=setTimeout(()=>{if(!APP.dayPick)openCard(false)},8000);
  setTimeout(()=>hooks.draw(),750);hooks.draw();
}

export function voteNames(yes,no){
  const col=(t,l,c)=>`<div><h3>${t} (${l.length})</h3><div class="chips">${l.length?l.map(n=>`<span class="chip${c}">${av(n)}${esc(n)}</span>`).join(''):`<span class="sub">${T('Nadie')}</span>`}</div></div>`;
  return `<div class="vn">${col(T('A favor'),yes,'')}${col(T('En contra'),no,' off')}</div>`;
}
export function voteBars(){
  const r=APP.S.res;if(!r)return '';
  if(r.at!==APP.resAnim){APP.resAnim=r.at;APP.resSeen=Date.now();setTimeout(()=>hooks.draw(),1300)}
  const tot=Math.max(1,r.yes+r.no+r.miss),an=Date.now()-APP.resSeen<1200;
  const row=(l,v,c)=>`<span>${l}</span><div class="bar ${c}"><i style="width:${100*v/tot}%"></i></div><b>${v}</b>`;
  return `<div class="card votecard"><div class="ch"><span class="ch-l"><span class="ai">${ic('vote')}</span><p class="eyebrow" style="margin:0">${T('Resultado de la votación')}</p></span></div><h2>${T('Votación contra {n}',{n:esc(r.t)})}</h2><div class="vr${an?' an':''}">${row(T('A favor'),r.yes,'')}${row(T('En contra'),r.no,'no')}${r.miss?row(T('Sin votar'),r.miss,'ms'):''}</div>${r.yn?voteNames(arr(r.yn),arr(r.nn)):''}<p class="verdict c ${r.out?'out':'safe'}">${T(r.out?G('{n} fue eliminado','{n} fue eliminada',r.g||''):'{n} se salva',{n:esc(r.t)})}</p></div>`;
}
export function liveVotes(){
  if(!APP.CFGR.openVote||!APP.VOTE||APP.VOTE.status!=='voting')return '';
  const vs=APP.VOTE.votes||{},by=v=>Object.keys(vs).filter(id=>vs[id]===v&&APP.PL[id]).map(id=>APP.PL[id].name);
  return voteNames(by(1),by(0));
}
export const pauseBanner=()=>APP.S&&APP.S.paused?`<div class="card pban"><span class="ai">${ic('pause')}</span><div class="pban-t"><b>${T('Partida en pausa')}</b><span>${T('La mesa pausó la partida.')}</span></div></div>`:'';
export function turnBar(){
  const S=APP.S;if(!S)return '';
  if(S.paused)return pauseBanner();
  if(!S.tl||!S.key)return '';
  const t0=APP.stepSeen[S.key]||(APP.stepSeen[S.key]=Date.now()),rem=Math.max(0,S.tl-(Date.now()-t0)/1000);
  return `<div class="tbw"><div class="bar tb"><i style="width:${Math.round(100*rem/S.tl)}%;animation:drain ${rem.toFixed(1)}s linear forwards"></i></div></div>`;
}
export function deckView(){
  const d=APP.CFGR.deck;if(!d)return '';
  return `<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('layers')}</span><h2>${T('Roles en juego')}</h2></span></div>${Object.entries(d).filter(([k])=>R[k]).map(([k,c])=>`<div class="deckr">${emb(k)}<div><b>${esc(rn(k))}${c>1?` ×${c}`:''}</b><p class="sub">${esc(RT(k).desc)} <button class="more" data-info="${k}">${T('Ver reglas')}</button></p></div></div>`).join('')}</div>`;
}
export const deckMini=()=>APP.CFGR.deck?`<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('layers')}</span><h2>${T('Roles en juego')}</h2></span></div><div class="deckmini">${Object.entries(APP.CFGR.deck).filter(([k])=>R[k]).map(([k,c])=>`<span class="dchip">${emb(k,'sm')}<span>${esc(rn(k))}</span>${c>1?`<b>×${c}</b>`:''}</span>`).join('')}</div></div>`:'';
export function fallen(){
  const D=ls().filter(x=>!x.alive);if(!D.length)return '';
  return `<div class="card"><div class="ch"><span class="ch-l"><span class="ai mut">${ic('skull')}</span><h2>${T('Eliminados')}</h2></span><span class="badge mut">${D.length}</span></div><div class="chips">${D.map(x=>chip(shownName(x),'off')).join('')}</div></div>`;
}
export function readyCard(){
  const L=ls(),pend=L.filter(x=>!x.ready),r=L.length-pend.length,n=L.length;
  return `<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('check')}</span><h2>${T('Listos')}</h2></span><span class="badge">${T('{r} de {n}',{r,n})}</span></div><div class="bar lg"><i style="width:${n?100*r/n:0}%"></i></div>${pend.length?`<p class="eyebrow" style="margin:14px 0 8px">${T('Faltan confirmar')}</p><div class="chips">${pend.map(x=>chip(x.name,x.online===false?'off':'')).join('')}</div>`:''}</div>`;
}
export function pubView(){
  const L=arr(APP.S&&APP.S.pub);if(!L.length)return '';
  const g=[];L.forEach(e=>{const k=JSON.stringify(e.h);if(!g.length||g[g.length-1].k!==k)g.push({k,h:e.h,t:[]});g[g.length-1].t.push(e.t)});
  return `<details class="card acc"><summary><span class="ai">${ic('book')}</span><h2>${T('Historial de la partida')}</h2><span class="acc-meta">${L.length}</span></summary><div class="acc-body chron">${g.map(x=>`<p class="subh">${esc(M(x.h))}</p><ul>${x.t.map(t=>`<li>${esc(M(t))}${trS(t)}</li>`).join('')}</ul>`).join('')}</div></details>`;
}
export function chronView(){
  const L=arr(APP.CHRON);if(!L.length)return '';
  const g=[];L.forEach(e=>{const k=JSON.stringify(e.h);if(!g.length||g[g.length-1].k!==k)g.push({k,h:e.h,t:[]});g[g.length-1].t.push(e.t)});
  return `<div class="card chron"><div class="ch"><span class="ch-l"><span class="ai">${ic('book')}</span><h2>${T('Crónica de la partida')}</h2></span></div>${g.map(x=>`<details open><summary>${esc(M(x.h))}</summary><ul>${x.t.map(t=>`<li>${esc(M(t))}${trS(t)}</li>`).join('')}</ul></details>`).join('')}</div>`;
}
export const simView=()=>SIM?`<div class="card sim"><div class="ch"><span class="ch-l"><span class="ai">${ic('sliders')}</span><h2>${T('Vista de prueba')}</h2></span><span class="tag">${T('simulación')}</span></div>${ls().map(x=>`<div class="rowl"><span class="rl-p"${x.alive?'':' style="opacity:.5"'}>${av(x.name)}<span>${esc(x.name)}${x.bot?` <span class="tag">${T('bot')}</span>`:''}</span></span><b>${R[x.role]?`${emb(x.role,'sm')} ${esc(rn(x.role,x.g))}`:'—'}</b></div>`).join('')}</div>`:'';

export const vSay=()=>APP.VOTE?(APP.VOTE.status==='second'?mk('vcall',{o:APP.PL[APP.VOTE.opener]?.name||'?',t:APP.PL[APP.VOTE.target]?.name||'?'}):mk('vopen',{t:APP.PL[APP.VOTE.target]?.name||'?'})):null;
export const timeUp=()=>APP.S.until&&!APP.S.paused&&Date.now()>=APP.S.until&&!APP.VOTE?msgP(mk('dtime'),' sm'):'';
export function fmtClock(r){const s=Math.ceil(r/1000);return r?`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`:T('¡Tiempo!')}
export function tickTimer(){
  const S=APP.S;if(!S||S.phase!=='day')return;
  const se=document.getElementById('stmr');
  if(se&&(S.suntil||S.srem!=null)){
    const sr=S.paused?(S.srem||0):Math.max(0,(S.suntil||0)-Date.now());
    se.textContent=S.paused?`${T('En pausa')} (${Math.ceil(sr/1000)} s)`:T('Quedan {s} s',{s:Math.ceil(sr/1000)});
    if(APP.isHost&&!S.paused&&S.suntil&&!sr&&APP.VOTE&&APP.VOTE.status==='second'){
      APP.VOTE=APP.VRAW=null;APP.secEnd=null;APP.secRem=null;APP.secAt=0;
      put('vote',null);put('ballots',null);
      update(ref(db,`rooms/${APP.code}/s`),{suntil:null,srem:null}).catch(()=>{});
    }
  }
  const ve=document.getElementById('vtmr');
  if(ve&&(S.vuntil||S.vrem!=null)){
    const vr=S.paused?(S.vrem||0):Math.max(0,(S.vuntil||0)-Date.now());
    ve.textContent=S.paused?`${T('En pausa')} (${Math.ceil(vr/1000)} s)`:T('Quedan {s} s',{s:Math.ceil(vr/1000)});
    if(APP.isHost&&!S.paused&&S.vuntil&&!vr&&APP.VOTE&&APP.VOTE.status==='voting'&&!APP.closeV){APP.closeV=true;ping()}
  }
  if(!S.paused&&S.until&&Date.now()>=S.until&&APP.timerDrawn!==S.until){
    APP.timerDrawn=S.until;
    if(!APP.isHost&&!APP.VIEW)buzz([50,40,50]);
    if(APP.isHost||APP.VIEW)hooks.draw();
  }
  if(!(APP.isHost||APP.VIEW)||(!S.until&&S.rem==null))return;
  const el=document.getElementById('tmr');
  if(S.paused){
    if(el){el.textContent=fmtClock(S.rem||0);el.parentElement.classList.remove('low')}
    return;
  }
  if(!S.until)return;
  const r=Math.max(0,S.until-Date.now());
  if(el){el.textContent=fmtClock(r);el.parentElement.classList.toggle('low',r<30000)}
  if(!APP.isHost)return;
  if(r>0&&r<=30000&&APP.tickSaid!==S.until){APP.tickSaid=S.until;AMB.fx('reloj')}
  if(!r&&APP.timerSaid!==S.until&&!APP.VOTE){APP.timerSaid=S.until;say(mk('dtime'))}
}
setInterval(tickTimer,500);

function deathMarkup(list,more=false){
  const items=arr(list);
  return `<div><p class="dt-k">${T(more?(items.length>1?'Además cayeron':'Además cayó'):(items.length>1?'Esta noche cayeron':'Esta noche cayó'))}</p>${items.map((d,i)=>{
    const s=M(d.text);let c=s.startsWith(d.name)?s.slice(d.name.length).trim():s;c=c.charAt(0).toUpperCase()+c.slice(1);
    let tr='';
    if(APP.BIL){const s2=Min(d.text,otherLang());let c2=s2.startsWith(d.name)?s2.slice(d.name.length).trim():s2;c2=c2.charAt(0).toUpperCase()+c2.slice(1);if(c2&&c2!==c)tr=`<span class="trs" lang="${otherLang()}">${esc(c2)}</span>`}
    return `<h1 class="dt-n" style="animation-delay:${i*1.4}s">${esc(d.name)}</h1><p class="dt-c" style="animation-delay:${i*1.4+.6}s">${esc(c)}${tr}</p>`;
  }).join('')}</div>`;
}
export async function showDeaths(list,speech,more=false){
  const el=document.getElementById('dth');
  if(APP.isHost)put('s/dth',{at:Date.now(),more:!!more,list}).catch(()=>{});
  el.innerHTML=deathMarkup(list,more);
  el.hidden=false;void el.offsetWidth;el.classList.add('on');AMB.fx('muerte');
  await nap(500);await say(speech);await nap(1000);
  if(APP.isHost)put('s/dth',null).catch(()=>{});
  el.classList.remove('on');await sleep(APP.FAST?200:950);el.hidden=true;el.innerHTML='';
}
/* Sincroniza la pantalla dramática de muertes en la vista del proyector cuando la mesa la activa o la cierra. */
let viewDthAt=0,viewDthT=0;
export function syncDeathsView(){
  if(!APP.VIEW)return;
  const el=document.getElementById('dth'),d=APP.S&&APP.S.dth;
  if(d&&d.at){
    clearTimeout(viewDthT);
    if(d.at!==viewDthAt){
      viewDthAt=d.at;
      el.innerHTML=deathMarkup(d.list,!!d.more);
      el.hidden=false;void el.offsetWidth;el.classList.add('on');
    }
  }else if(viewDthAt){
    viewDthAt=0;
    el.classList.remove('on');
    clearTimeout(viewDthT);
    viewDthT=setTimeout(()=>{if(!viewDthAt){el.hidden=true;el.innerHTML=''}},950);
  }
}

/* Cortinilla dramática sincronizada (anochecer / amanecer) en la mesa y el proyector. */
function cueMarkup(kind,n){
  const isN=kind==='night';
  return `<div class="trn-b"><span class="trn-i">${ic(isN?'moon':'sun')}</span><p class="trn-k">${T(isN?'Cae la noche':'Amanece')}</p><h1 class="trn-t">${T(isN?'Noche {n}':'Día {n}',{n:n||1})}</h1></div>`;
}
export async function showCue(kind,n){
  const el=document.getElementById('trn');if(!el)return;
  const red=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(APP.FAST||red){await nap(red?500:180);return}
  if(APP.isHost)put('s/cue',{at:Date.now(),k:kind,n:n||1}).catch(()=>{});
  el.className=kind;el.innerHTML=cueMarkup(kind,n);
  el.hidden=false;void el.offsetWidth;el.classList.add('on');
  await sleep(1650);
  if(APP.isHost)put('s/cue',null).catch(()=>{});
  el.classList.remove('on');await sleep(650);el.hidden=true;el.innerHTML='';el.className='';
}
let viewCueAt=0,viewCueT=0,viewCueSafe=0;
export function syncCueView(){
  if(!APP.VIEW)return;
  const el=document.getElementById('trn'),c=APP.S&&APP.S.cue;if(!el)return;
  if(c&&c.at){
    clearTimeout(viewCueT);
    if(c.at!==viewCueAt){
      viewCueAt=c.at;
      el.className=c.k||'night';el.innerHTML=cueMarkup(c.k,c.n);
      el.hidden=false;void el.offsetWidth;el.classList.add('on');
      clearTimeout(viewCueSafe);
      viewCueSafe=setTimeout(()=>{if(viewCueAt===c.at){viewCueAt=0;el.classList.remove('on');viewCueT=setTimeout(()=>{if(!viewCueAt){el.hidden=true;el.innerHTML='';el.className=''}},650)}},4500);
    }
  }else if(viewCueAt){
    viewCueAt=0;clearTimeout(viewCueSafe);
    el.classList.remove('on');
    clearTimeout(viewCueT);
    viewCueT=setTimeout(()=>{if(!viewCueAt){el.hidden=true;el.innerHTML='';el.className=''}},650);
  }
}

/* Guía rápida y discreta de frases para el debate (en el celular del jugador durante el día). */
const DEBATE_PHRASES=[
  'Sospecho de… porque…',
  'Confío en… porque…',
  'No soy lobo, soy de la aldea.',
  '¿Por qué votaste a favor / en contra?',
  'Secundo la votación contra…',
  'Todavía no tenemos pruebas suficientes.',
  '¿Alguien tiene información de esta noche?',
  'Por mí podemos pasar a la noche.'
];
export function phrasesView(){
  const L2=otherLang();
  return `<details class="card acc"><summary><span class="ai">${ic('chat')}</span><h2>${T('Frases para el debate')}</h2></summary><div class="acc-body chron"><ul>${DEBATE_PHRASES.map(p=>{
    const a=T(p),b=APP.BIL?inLang(L2,()=>T(p)):'';
    return `<li>${esc(a)}${b&&b!==a?`<span class="trs" lang="${L2}">${esc(b)}</span>`:''}</li>`;
  }).join('')}</ul></div></details>`;
}

export function openRole(k){
  const r=RT(k),el=document.getElementById('sheet');if(!r)return;
  el.innerHTML=`<div class="pane" role="dialog" aria-modal="true" aria-labelledby="shT">
    <div class="shh">${emb(k,'lg')}<div><h2 id="shT">${esc(r.n)}</h2><span class="tag">${T('Bando: {t}',{t:teamName(r.team)})}</span></div></div>
    <p class="lead">${esc(r.desc)}</p>
    <h3>${T('Cómo juega')}</h3><p>${esc(r.how||r.desc)}</p>
    ${r.cases&&r.cases.length?`<h3>${T('Casos especiales')}</h3><ul>${r.cases.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`:''}
    <button class="btn" id="shx">${T('Entendido')}</button></div>`;
  el.hidden=false;
  const kd=e=>{if(e.key==='Escape')close()};
  const close=()=>{el.hidden=true;el.innerHTML='';document.removeEventListener('keydown',kd)};
  document.addEventListener('keydown',kd);
  el.onclick=e=>{if(e.target===el)close()};
  on('shx',close);document.getElementById('shx').focus();
}

export function renameSheet(){
  const el=document.getElementById('sheet'),cur=APP.PL[APP.me]?.name||'';
  el.innerHTML=`<div class="pane" role="dialog" aria-modal="true" aria-labelledby="rnT"><h2 id="rnT">${T('Cambiar mi nombre')}</h2><p class="sub">${T('Así te van a ver la mesa y los demás jugadores.')}</p>
    <label class="fl" for="rnI">${T('Nuevo nombre')}</label><input id="rnI" maxlength="16" autocomplete="nickname" value="${esc(cur)}"><div class="err" id="rnE"></div>
    <button class="btn" id="rnS">${T('Guardar')}</button><button class="btn alt" id="rnX">${T('Cancelar')}</button></div>`;
  el.hidden=false;
  const close=()=>{el.hidden=true;el.innerHTML='';document.removeEventListener('keydown',kd)};
  const kd=e=>{if(e.key==='Escape')close();if(e.key==='Enter')save()};
  const save=async()=>{
    const n=document.getElementById('rnI').value.trim(),er=document.getElementById('rnE');
    if(!n)return er.textContent=T('Escribí un nombre.');
    if(n===cur)return close();
    if(APP.S?.phase!=='lobby')return er.textContent=T('La partida ya empezó: el nombre se puede cambiar solo en la sala de espera.');
    if(ls().some(x=>x.id!==APP.me&&x.name.toLowerCase()===n.toLowerCase()))return er.textContent=T('Ese nombre ya está en la sala. Elegí otro.');
    try{await set(ref(db,`rooms/${APP.code}/players/${APP.me}/name`),n);close()}catch(e){er.textContent=T('No se pudo guardar. Revisá tu conexión.')}
  };
  document.addEventListener('keydown',kd);el.onclick=e=>{if(e.target===el)close()};
  on('rnS',save);on('rnX',close);const i=document.getElementById('rnI');i.focus();i.select();
}
export const bindInfo=root=>(root||$).querySelectorAll('[data-info]').forEach(b=>b.onclick=ev=>{ev.stopPropagation();openRole(b.dataset.info)});

/* QR y URLs compartibles. */
let qrLib=null;
const loadQR=()=>qrLib||(qrLib=new Promise((res,rej)=>{
  const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  s.onload=()=>window.qrcode?res(window.qrcode):rej();s.onerror=()=>{qrLib=null;rej()};document.head.appendChild(s);
}));
export const viewURL=()=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('ver',APP.code);return u.toString()};
export const joinURL=()=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('sala',APP.code);return u.toString()};
export const deckURL=(w,r,name='')=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('mazo',encodeDeck(w,r,name));return u.toString()};
export function showQR(){
  loadQR().then(qrcode=>{
    const el=document.getElementById('qr');if(!el||!APP.code)return;
    const g=qrcode(0,'M');g.addData(joinURL());g.make();
    el.innerHTML=g.createSvgTag({cellSize:4,margin:0,scalable:true});
  }).catch(()=>{});
}

export const presetSummary=p=>[T(p.wolves===1?'1 lobo':'{n} lobos',{n:p.wolves}),Object.entries(p.roles).map(([k,c])=>rn(k)+(c>1?` ×${c}`:'')).join(', '),T('desde {n} jugadores',{n:minPlayers(p.wolves,spOf(p.roles))})].filter(Boolean).join(' · ');
export const downloadChron=()=>dlSummary({code:APP.code,players:ls(),reveal:APP.REV,winner:APP.S.winner,chron:APP.CHRON});
export const dlBtn=()=>`<button class="btn alt" id="dl">${ic('download')}${T('Descargar resumen')}</button>`;
