/* ============================================================
   Pantalla de la mesa (host): selector de roles, mazos guardados y vistas de partida.
   ============================================================ */
import {R,specials,maxCopies,setupIssue,fullDeck,minPlayers,balance,balanceLevel} from "./engine.js";
import {LANG,T,RT,rn,G,lines,winText,setupText,rolesSummary} from "./i18n.js";
import {AMB} from "./audio.js";
import {unlockAudio,rateLabel,stepRate,setFastSpeech,setVoicePref,refreshVoiceUI,say} from "./speech.js";
import {APP,CFG,SIM,$,esc,on,pick,okInt,cleanRoles,saveCfg,put,ls,alive,nm,spList,shownName,emb,ping,hooks} from "./state.js";
import {ic,av,phase,chip,tiles,langSw,bilSw,msgP,rolesTable,endMsg,voteBars,liveVotes,turnBar,deckMini,fallen,readyCard,pubView,pauseBanner,chronView,simView,vSay,timeUp,tickTimer,bindInfo,showQR,viewURL,joinURL,deckURL,presetSummary,downloadChron,dlBtn} from "./ui.js";
import {addBots} from "./bots.js";

/* ---------- Selector de roles del lobby ---------- */
const roleGroups=()=>{const sp=specials();return [
  {id:'aldea',t:T('Aldea'),ks:sp.filter(k=>R[k].team==='aldea'&&!R[k].lobbyGroup)},
  {id:'lobos',t:T('Lobos'),ks:sp.filter(k=>R[k].team==='lobos')},
  {id:'solo',t:T('Bando propio o variable'),ks:sp.filter(k=>R[k].team==='solo'||R[k].team==='neutral'||R[k].lobbyGroup==='variable')}]};
const openGroups={aldea:true};
const openAcc={};
const BALTX={lobos2:'Mucha ventaja para los lobos',lobos1:'Leve ventaja para los lobos',par:'Bastante parejo',aldea1:'Leve ventaja para la aldea',aldea2:'Mucha ventaja para la aldea'};

function roleCard(k){
  const r=RT(k),c=CFG.roles[k]||0,mx=maxCopies(k);
  return `<div class="rc${c?' on':''}" data-r="${k}">${emb(k)}<div class="rb"><b>${esc(r.n)}</b><p>${esc(r.desc)}</p>
    <div class="rf">${mx>1?`<span class="step sm"><button data-dec="${k}" aria-label="${T('Quitar una copia de {n}',{n:esc(r.n)})}">−</button><b>${c}</b><button data-inc="${k}" aria-label="${T('Sumar una copia de {n}',{n:esc(r.n)})}">+</button></span>`
      :`<button class="tog" aria-pressed="${c?'true':'false'}" aria-label="${esc(r.n)}: ${T(c?'incluido':'agregar')}">${T(c?'Incluido':'Agregar')}</button>`}
    <button class="more" data-info="${k}">${T('Ver reglas')}</button></div></div></div>`;
}
function rolesPicker(){
  return `<details class="card acc" data-acc="roles" id="rp"${openAcc.roles?' open':''}><summary><span class="ai">${ic('cards')}</span><h2>${T('Roles')}</h2><span class="acc-meta ac" id="rpMeta"></span></summary>
  <div class="acc-body"><p class="sub" id="rsum" style="margin-top:10px"></p><div class="bal" id="bal"></div>
  ${roleGroups().map(g=>`<details class="rsec" data-rg="${g.id}"${openGroups[g.id]?' open':''}><summary><span>${g.t}</span><span class="cnt" data-gc="${g.id}"></span></summary>
    ${g.id==='lobos'?`<div class="rbase">${emb('lobo')}<div class="rb"><b>${T('Lobos comunes')}</b><p>${esc(RT('lobo').desc)} <button class="more" data-info="lobo">${T('Ver reglas')}</button></p></div><span class="step"><button id="wm" aria-label="${T('Un lobo menos')}">−</button><b id="wv">${CFG.wolves}</b><button id="wp" aria-label="${T('Un lobo más')}">+</button></span></div>`:''}
    <div class="rgrid">${g.ks.map(roleCard).join('')}</div></details>`).join('')}
  <p class="sub">${T('Los lugares que sobran se completan con')} <button class="more" data-info="aldeano">${T('Aldeanos')}</button>.</p></div></details>`;
}
function refreshRoles(){
  const rp=document.getElementById('rp');if(!rp)return;
  rp.querySelectorAll('.rc').forEach(el=>{
    const k=el.dataset.r,n=CFG.roles[k]||0;el.classList.toggle('on',n>0);
    const t=el.querySelector('.tog');if(t){t.textContent=T(n?'Incluido':'Agregar');t.setAttribute('aria-pressed',n?'true':'false');t.setAttribute('aria-label',`${rn(k)}: ${T(n?'incluido':'agregar')}`)}
    const sb=el.querySelector('.step b');if(sb)sb.textContent=n;
  });
  roleGroups().forEach(g=>{const n=g.ks.reduce((s,k)=>s+(CFG.roles[k]||0),0)+(g.id==='lobos'?CFG.wolves:0),el=rp.querySelector(`[data-gc="${g.id}"]`);if(el)el.textContent=n?T(n>1?'{n} elegidos':'{n} elegido',{n}):''});
  const wv=document.getElementById('wv');if(wv)wv.textContent=CFG.wolves;
  const n=ls().length,sp=spList(),tot=CFG.wolves+sp.length,lw=CFG.wolves+sp.filter(k=>R[k].team==='lobos').length,ald=Math.max(0,n-tot),err=setupText(setupIssue(n,CFG.wolves,sp)),s=document.getElementById('rsum');
  const rm=document.getElementById('rpMeta');if(rm)rm.textContent=T(tot===1?'{n} elegido':'{n} elegidos',{n:tot});
  if(s)s.innerHTML=`${rolesSummary(n,lw,sp.length,ald)}${err?` <span class="err">${esc(err)}</span>`:''}`;
  const bl=document.getElementById('bal');
  if(bl){
    const nE=Math.max(n,minPlayers(CFG.wolves,sp)),b=balance(fullDeck(nE,CFG.wolves,sp)),lv=balanceLevel(b),pos=Math.max(0,Math.min(100,50+b/16*50));
    const tip=lv==='par'?'':T(lv.startsWith('lobos')?'Para emparejar: sumá roles de la aldea o quitá un lobo.':'Para emparejar: sumá un lobo o un rol del bando de los lobos, o quitá roles de la aldea.');
    bl.innerHTML=`<div class="balh"><span>${T('Equilibrio')}</span><b class="${lv}">${T(BALTX[lv])}</b></div>
      <div class="balm" role="img" aria-label="${T('Equilibrio')}: ${T(BALTX[lv])}"><i style="left:${pos}%"></i></div>
      <div class="ball"><span>${T('Lobos')}</span><span>${T('Aldea')}</span></div>
      <p class="sub">${T(nE>n?'Calculado para {n} jugadores, el mínimo para este mazo.':'Calculado para los {n} jugadores de la sala.',{n:nE})} ${tip} ${T('Es una estimación: sirve de guía, no es exacta.')}</p>`;
  }
  saveCfg();refreshPresets();
}
function bindRoles(){
  const rp=document.getElementById('rp');if(!rp)return;
  bindInfo(rp);
  rp.addEventListener('click',ev=>{
    if(ev.target.closest('[data-info]'))return;
    const inc=ev.target.closest('[data-inc]'),dec=ev.target.closest('[data-dec]');
    if(inc||dec){const k=inc?inc.dataset.inc:dec.dataset.dec;CFG.roles[k]=Math.max(0,Math.min(maxCopies(k),(CFG.roles[k]||0)+(inc?1:-1)));refreshRoles();return}
    const c=ev.target.closest('.rc');
    if(c&&maxCopies(c.dataset.r)===1){const k=c.dataset.r;CFG.roles[k]=CFG.roles[k]?0:1;refreshRoles()}
  });
  rp.querySelectorAll('.rsec').forEach(d=>d.addEventListener('toggle',()=>{openGroups[d.dataset.rg]=d.open}));
  refreshRoles();
}

/* ---------- Mazos guardados ---------- */
const PKEY='aw-mazos';
let PRESETS=(()=>{try{const o=JSON.parse(localStorage.getItem(PKEY)||'null');if(Array.isArray(o))return o.filter(x=>x&&typeof x.name==='string'&&x.name.trim()).map(x=>({id:String(x.id||Math.random().toString(36).slice(2)),name:x.name.trim().slice(0,30),wolves:okInt(x.wolves,1,20)?x.wolves:1,roles:cleanRoles(x.roles)}))}catch(e){}return null})();
let curPreset=null;
const savePresets=()=>{try{localStorage.setItem(PKEY,JSON.stringify(PRESETS))}catch(e){}};
const seedPresets=()=>[
  {id:'p1',name:T('Clásico'),wolves:2,roles:{vidente:1,doctor:1}},
  {id:'p2',name:T('Intermedio'),wolves:2,roles:{esbirro:1,vidente:1,doctor:1,cazador:1,bruja:1,cupido:1}},
  {id:'p4',name:T('Avanzado'),wolves:1,roles:{lobo_cachorro:1,silenciador:1,nino_salvaje:1,mason:2,tabernero:1,vidente:1,doctor:1,cazador:1}},
  {id:'p3',name:T('Caos'),wolves:2,roles:{esbirro:1,asesino:1,flautista:1,curtidor:1,perro:1,doble:1,vidente:1,doctor:1,bruja:1,cazador:1,guardaespaldas:1,aprendiz:1}}];
const deckKey=(w,r)=>w+'|'+Object.keys(r||{}).filter(k=>r[k]>0).sort().map(k=>k+':'+r[k]).join(',');
let mzMsg='';

function exportPresets(){
  const d=new Date(),ymd=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const data={version:1,presets:PRESETS.map(p=>({name:p.name,wolves:p.wolves,roles:cleanRoles(p.roles)}))};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=`auto-werewolf-mazos-${ymd}.json`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function importPresets(file){
  if(!file)return;
  const fr=new FileReader();
  fr.onload=()=>{
    try{
      const raw=JSON.parse(String(fr.result||''));
      const list=Array.isArray(raw)?raw:Array.isArray(raw?.presets)?raw.presets:null;
      if(!list)throw new Error('invalid');
      const existing=new Set(PRESETS.map(p=>p.name.toLowerCase()));
      let added=0;
      for(const x of list){
        if(!x||typeof x.name!=='string'||!x.name.trim())continue;
        const name=x.name.trim().slice(0,30);
        if(existing.has(name.toLowerCase()))continue;
        existing.add(name.toLowerCase());
        PRESETS.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),name,wolves:okInt(x.wolves,1,20)?x.wolves:1,roles:cleanRoles(x.roles)});
        added++;
      }
      if(added){savePresets();mzMsg=T(added===1?'Se importó 1 mazo.':'Se importaron {n} mazos.',{n:added})}
      else mzMsg=T('No se encontraron mazos nuevos en el archivo.');
    }catch(e){mzMsg=T('El archivo no contiene una lista de mazos válida.')}
    refreshPresets();
  };
  fr.readAsText(file);
}

function shareDeck(w,r,name,btn){
  const url=deckURL(w,r,name),prev=btn?btn.textContent:'';
  const ok=()=>{if(!btn)return;btn.textContent=T('¡Enlace copiado!');clearTimeout(btn._t);btn._t=setTimeout(()=>{if(btn.isConnected)btn.textContent=prev},2000)};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(ok,()=>prompt(T('Copiá este enlace para compartir el mazo:'),url));
  else prompt(T('Copiá este enlace para compartir el mazo:'),url);
}
function presetsCard(){
  if(!PRESETS){PRESETS=seedPresets();savePresets();try{localStorage.setItem('aw-seed-p4','1')}catch(e){}}
  else{
    try{
      if(!localStorage.getItem('aw-seed-p4')){
        localStorage.setItem('aw-seed-p4','1');
        const adv=seedPresets().find(x=>x.id==='p4');
        if(adv&&!PRESETS.some(x=>x.id==='p4'||x.name.toLowerCase()===adv.name.toLowerCase())){PRESETS.splice(Math.min(2,PRESETS.length),0,adv);savePresets()}
      }
    }catch(e){}
  }
  const now=deckKey(CFG.wolves,CFG.roles),cur=PRESETS.find(p=>p.id===curPreset),mod=cur&&deckKey(cur.wolves,cur.roles)!==now;
  const activeP=PRESETS.find(p=>deckKey(p.wolves,p.roles)===now);
  const mzMeta=document.getElementById('mzMeta');
  if(mzMeta){
    mzMeta.textContent=activeP?activeP.name:T(PRESETS.length===1?'1 mazo':'{n} mazos',{n:PRESETS.length});
    mzMeta.classList.toggle('ac',!!activeP);
  }
  const rows=PRESETS.map(p=>{const used=deckKey(p.wolves,p.roles)===now;return `<div class="mzr${used?' on':''}"><div class="rb"><b>${esc(p.name)}</b><p>${esc(presetSummary(p))}</p></div><div class="mzb"><button class="tog" data-mu="${p.id}" aria-pressed="${used}">${T(used?'En uso':'Usar')}</button><div class="mzlinks"><button class="more" data-me="${p.id}" aria-label="${T('Editar {n}',{n:esc(p.name)})}">${T('Editar')}</button>·<button class="more" data-msh="${p.id}" aria-label="${T('Compartir {n}',{n:esc(p.name)})}">${T('Compartir')}</button></div></div></div>`}).join('')||`<p class="sub">${T('Todavía no hay mazos guardados.')}</p>`;
  return `<p class="sub" style="margin-top:8px">${T('Cargá un mazo con un toque: cambia los lobos y los roles, no las reglas. Se guardan en este dispositivo.')}</p><div class="mzl">${rows}</div>
    ${mod?`<p class="sub mzm">${T('Cambiaste los roles de «{n}».',{n:esc(cur.name)})}</p><div class="mzact"><button class="btn" data-ms="upd">${T('Guardar los cambios')}</button><button class="btn alt" data-ms="new">${T('Guardar como mazo nuevo')}</button></div>`
      :`<button class="btn alt" data-ms="new">${T('Guardar los roles elegidos como mazo')}</button>`}
    <div class="mzbar"><button class="btn alt" data-msh="cur">${T('Copiar enlace del mazo actual')}</button><button class="btn alt" data-mx="exp">${T('Exportar mazos')}</button><button class="btn alt" data-mx="imp">${T('Importar mazos')}</button></div>
    <input type="file" id="mzF" accept=".json,application/json" hidden>
    ${mzMsg?`<p class="sub" style="margin-top:8px">${esc(mzMsg)}</p>`:''}`;
}
function refreshPresets(){const el=document.getElementById('mz');if(!el)return;const h=presetsCard();if(el._h!==h){el._h=h;el.innerHTML=h}}
function bindPresets(){
  const el=document.getElementById('mz');if(!el)return;
  el.addEventListener('click',ev=>{
    const u=ev.target.closest('[data-mu]'),e=ev.target.closest('[data-me]'),s=ev.target.closest('[data-ms]'),sh=ev.target.closest('[data-msh]'),mx=ev.target.closest('[data-mx]');
    if(u){const p=PRESETS.find(x=>x.id===u.dataset.mu);if(!p)return;CFG.wolves=p.wolves;CFG.roles={...p.roles};curPreset=p.id;refreshRoles()}
    else if(e)presetSheet(e.dataset.me);
    else if(sh){
      if(sh.dataset.msh==='cur'){const cur=PRESETS.find(x=>x.id===curPreset&&deckKey(x.wolves,x.roles)===deckKey(CFG.wolves,CFG.roles));shareDeck(CFG.wolves,CFG.roles,cur?cur.name:'',sh)}
      else{const p=PRESETS.find(x=>x.id===sh.dataset.msh);if(p)shareDeck(p.wolves,p.roles,p.name,sh)}
    }
    else if(mx){
      if(mx.dataset.mx==='exp')exportPresets();
      else{const f=el.querySelector('#mzF');if(f){f.value='';f.click()}}
    }
    else if(s){if(s.dataset.ms==='upd'){const p=PRESETS.find(x=>x.id===curPreset);if(p){p.wolves=CFG.wolves;p.roles={...cleanRoles(CFG.roles)};savePresets();refreshPresets()}}else presetSheet(null)}
  });
  el.addEventListener('change',ev=>{if(ev.target.id==='mzF')importPresets(ev.target.files&&ev.target.files[0])});
  refreshPresets();
}
function presetSheet(id){
  const p=id?PRESETS.find(x=>x.id===id):null;if(id&&!p)return;
  const cur={wolves:CFG.wolves,roles:cleanRoles(CFG.roles)},differs=p&&deckKey(p.wolves,p.roles)!==deckKey(cur.wolves,cur.roles);
  const el=document.getElementById('sheet');
  el.innerHTML=`<div class="pane" role="dialog" aria-modal="true" aria-labelledby="mzT"><h2 id="mzT">${T(p?'Editar mazo':'Guardar mazo')}</h2>
    <label class="fl" for="mzI">${T('Nombre del mazo')}</label><input id="mzI" maxlength="30" value="${esc(p?p.name:'')}" placeholder="${T('Por ejemplo: Clase de 3.º')}"><div class="err" id="mzE"></div>
    <p class="sub">${T(p?'Roles de este mazo:':'Se guarda con los roles elegidos ahora:')} ${esc(presetSummary(p||cur))}</p>
    <button class="btn" id="mzS">${T('Guardar')}</button>
    ${differs?`<button class="btn alt" id="mzR">${T('Reemplazar sus roles por los elegidos ahora')}</button><p class="sub" style="font-size:13px">${T('Elegidos ahora:')} ${esc(presetSummary(cur))}</p>`:''}
    ${p?`<button class="btn danger" id="mzD">${T('Eliminar mazo')}</button>`:''}
    <button class="btn alt" id="mzX">${T('Cancelar')}</button></div>`;
  el.hidden=false;
  const close=()=>{el.hidden=true;el.innerHTML='';document.removeEventListener('keydown',kd)};
  const kd=e=>{if(e.key==='Escape')close();if(e.key==='Enter'&&e.target.id==='mzI')save()};
  const done=()=>{savePresets();close();refreshPresets()};
  const save=()=>{
    const n=document.getElementById('mzI').value.trim(),er=document.getElementById('mzE');
    if(!n)return er.textContent=T('Escribí un nombre.');
    if(PRESETS.some(x=>x!==p&&x.name.toLowerCase()===n.toLowerCase()))return er.textContent=T('Ya hay un mazo con ese nombre.');
    if(p)p.name=n;else{const np={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:n,...cur};PRESETS.push(np);curPreset=np.id}
    done();
  };
  document.addEventListener('keydown',kd);el.onclick=e=>{if(e.target===el)close()};
  on('mzS',save);on('mzX',close);
  on('mzR',()=>{p.wolves=cur.wolves;p.roles=cur.roles;curPreset=p.id;const n=document.getElementById('mzI').value.trim();if(n&&!PRESETS.some(x=>x!==p&&x.name.toLowerCase()===n.toLowerCase()))p.name=n;done()});
  on('mzD',()=>{if(!confirm(T('¿Eliminar el mazo «{n}»? No se puede deshacer.',{n:p.name})))return;PRESETS=PRESETS.filter(x=>x!==p);if(curPreset===p.id)curPreset=null;done()});
  const i=document.getElementById('mzI');i.focus();if(p)i.select();
}

const stepper=(id,label,val,hint='')=>`<div class="set"><span class="ot"><b>${label}</b>${hint?`<small>${hint}</small>`:''}</span><span class="step"><button id="${id}m" aria-label="${T('Menos')}">−</button><b id="${id}v">${val}</b><button id="${id}p" aria-label="${T('Más')}">+</button></span></div>`;
const opt=(id,on,t,d='')=>`<label class="opt"><span class="ot"><b>${t}</b>${d?`<small>${d}</small>`:''}</span><input type="checkbox" id="${id}" ${on?'checked':''}><i class="sw" aria-hidden="true"></i></label>`;
const rulesMeta=()=>{
  const onCnt=[CFG.docNoRepeat,CFG.safeFirst,CFG.reveal,CFG.openVote,CFG.timer,CFG.maxVotes>0].filter(Boolean).length;
  const parts=[CFG.turn?T('{n} s',{n:CFG.turn}):T('Sin límite')];
  if(onCnt)parts.push(T(onCnt===1?'1 activa':'{n} activas',{n:onCnt}));
  return parts.join(' · ');
};

export function drawHost(){
  const S=APP.S,PL=APP.PL,VOTE=APP.VOTE,p=S.phase;
  if(p==='lobby'){
    if(!document.getElementById('pl')){
      $.innerHTML=`<div class="cols lt"><div>
      <div class="card joincard"><p class="eyebrow">${T('Código de la sala')}</p>${tiles(APP.code)}<div class="qr" id="qr" role="img" aria-label="${T('Código QR para entrar a la sala')}"></div><p class="sub">${T('Cada jugador escanea el QR con la cámara del celular, o entra con este código.')}</p><button class="btn alt copybtn" id="cpL">${ic('link')}<span>${T('Copiar enlace de invitación')}</span></button></div>
      <div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('users')}</span><h2>${T('Jugadores')}</h2></span><span class="badge" id="cnt"></span></div><div class="chips" id="pl"></div></div>
      <div class="card projcard"><span class="ai">${ic('tv')}</span><div class="pt"><h2>${T('Vista para el proyector')}</h2><p>${T('Solo muestra la partida, sin controles ni roles secretos. Abrila en la computadora conectada al proyector.')}</p></div><a class="btn alt" href="${esc(viewURL())}" target="_blank" rel="noopener">${T('Abrir la vista para el proyector')}</a></div>
      ${SIM?`<div class="card sim"><div class="ch"><h2>${T('Simulación')}</h2><span class="tag">${T('prueba')}</span></div><p class="sub">${T('Los bots juegan solos y eligen al azar. Podés mezclarlos con jugadores reales.')}</p>
        <div class="grid"><button id="b1">${T('Agregar 1 bot')}</button><button id="b5">${T('Agregar 5 bots')}</button></div>
        <div style="margin-top:12px">${opt('fa',APP.FAST,T('Narración rápida'),T('Sin voz y con pausas mínimas.'))}${opt('au',APP.AUTO,T('Autojuego'),T('Los bots votan y la mesa pasa a la noche sola.'))}</div></div>`:''}
      <details class="card acc" data-acc="narrator"${openAcc.narrator?' open':''}><summary><span class="ai">${ic('mic')}</span><h2>${T('Narrador')}</h2><span class="acc-meta" id="nMeta">${LANG.toUpperCase()} · ${esc(rateLabel())}</span></summary>
        <div class="acc-body"><label class="fl">${T('Idioma')}</label>${langSw('l')}<p class="sub" style="font-size:13px">${T('La mesa narra en el idioma elegido en este dispositivo. Cada jugador puede elegir el suyo en su celular.')}</p>
        ${bilSw()}
        <label class="fl" for="vs">${T('Voz')}</label><select id="vs"></select><p class="sub" id="vh" style="font-size:13px"></p>
        ${stepper('vr',T('Velocidad de la voz'),rateLabel(),T('Más lenta ayuda a quienes están aprendiendo el idioma.'))}
        <button class="btn alt" id="vt" style="margin-top:8px">${ic('vol')}${T('Probar voz')}</button></div></details>
      <details class="card acc" data-acc="sound"${openAcc.sound?' open':''}><summary><span class="ai">${ic('vol')}</span><h2>${T('Sonido')}</h2><span class="acc-meta" id="sMeta">${Math.round(AMB.getBedVol()*100)}% · ${Math.round(AMB.getFxVol()*100)}%</span></summary>
        <div class="acc-body"><div class="volr"><div class="volh"><span>${T('Música ambiental')}</span><b id="vbv">${Math.round(AMB.getBedVol()*100)}%</b></div><input type="range" class="rng" id="vb" min="0" max="100" step="5" value="${Math.round(AMB.getBedVol()*100)}" aria-label="${T('Música ambiental')}"></div>
        <div class="volr"><div class="volh"><span>${T('Efectos de sonido')}</span><b id="vfv">${Math.round(AMB.getFxVol()*100)}%</b></div><input type="range" class="rng" id="vf" min="0" max="100" step="5" value="${Math.round(AMB.getFxVol()*100)}" aria-label="${T('Efectos de sonido')}"></div>
        <p class="ast" id="ast"><i></i><span></span></p>
        <button class="btn alt" id="fxT" style="margin-top:10px">${ic('vol')}${T('Probar efecto')}</button></div></details>
      </div><div>
      <details class="card acc" data-acc="rules"${openAcc.rules?' open':''}><summary><span class="ai">${ic('sliders')}</span><h2>${T('Reglas de la partida')}</h2><span class="acc-meta" id="rMeta">${esc(rulesMeta())}</span></summary>
        <div class="acc-body">
          <p class="subh">${T('Opciones')}</p>
          ${opt('dr',CFG.docNoRepeat,T('El Doctor no repite objetivo'),T('No puede proteger a la misma persona dos noches seguidas.'))}
          ${opt('sf',CFG.safeFirst,T('Primera noche sin ataques'),T('En la noche 1 nadie muere: lobos y asesinos recién atacan desde la noche 2.'))}
          ${opt('rv',CFG.reveal,T('Revelar el rol de cada eliminado'),T('Al morir, todos ven qué carta tenía.'))}
          ${opt('ov2',CFG.openVote,T('Votación a la vista'),T('Se ve en vivo quién vota a favor y quién en contra.'))}
          ${stepper('mv',T('Votaciones máximas por día'),CFG.maxVotes?String(CFG.maxVotes):T('Sin límite'),T('Al alcanzar el límite, hay que pasar a la noche.'))}
          <p class="subh">${T('Tiempos')}</p>
          ${stepper('u',T('Tiempo por turno nocturno'),CFG.turn?T('{n} s',{n:CFG.turn}):T('Sin límite'),T('Si alguien no actúa a tiempo, su turno se omite.'))}
          ${stepper('st2',T('Tiempo para secundar'),CFG.stime?T('{n} s',{n:CFG.stime}):T('Sin límite'),T('Si nadie secunda un pedido de votación a tiempo, se cancela solo.'))}
          ${stepper('vt2',T('Tiempo para votar'),CFG.vtime?T('{n} s',{n:CFG.vtime}):T('Sin límite'),T('Si se acaba el tiempo, la votación se cierra con los votos actuales.'))}
          ${opt('tm',CFG.timer,T('Temporizador de debate'),T('Avisa cuando se acaba el tiempo; no corta el debate.'))}
          ${stepper('tm',T('Minutos por día'),CFG.tmin)}
        </div></details>
      <details class="card acc" data-acc="decks"${openAcc.decks?' open':''}><summary><span class="ai">${ic('layers')}</span><h2>${T('Mazos guardados')}</h2><span class="acc-meta" id="mzMeta"></span></summary>
        <div class="acc-body" id="mz"></div></details>
      ${rolesPicker()}
      </div></div>
      <div class="startbar"><div class="in"><div class="err" id="er"></div><button class="btn" id="go">${T('Iniciar partida')}</button></div></div>`;
      $.querySelectorAll('.card.acc').forEach(d=>d.addEventListener('toggle',()=>{openAcc[d.dataset.acc]=d.open}));
      bindPresets();bindRoles();
      showQR();
      on('cpL',ev=>{
        const btn=ev.currentTarget,url=joinURL();
        const ok=()=>{const sp=btn.querySelector('span');if(sp)sp.textContent=T('¡Enlace copiado!');btn.classList.add('ok');clearTimeout(btn._t);btn._t=setTimeout(()=>{if(btn.isConnected){if(sp)sp.textContent=T('Copiar enlace de invitación');btn.classList.remove('ok')}},2000)};
        if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(ok,()=>prompt(T('Copiá este enlace para invitar a la sala:'),url));
        else prompt(T('Copiá este enlace para invitar a la sala:'),url);
      });
      const syncRulesMeta=()=>{const el=document.getElementById('rMeta');if(el)el.textContent=rulesMeta()};
      document.getElementById('dr').onchange=ev=>{CFG.docNoRepeat=ev.target.checked;saveCfg();syncRulesMeta()};
      document.getElementById('sf').onchange=ev=>{CFG.safeFirst=ev.target.checked;saveCfg();syncRulesMeta()};
      document.getElementById('rv').onchange=ev=>{CFG.reveal=ev.target.checked;saveCfg();syncRulesMeta()};
      document.getElementById('ov2').onchange=ev=>{CFG.openVote=ev.target.checked;saveCfg();syncRulesMeta()};
      document.getElementById('tm').onchange=ev=>{CFG.timer=ev.target.checked;saveCfg();syncRulesMeta()};
      const setMv=v=>{CFG.maxVotes=Math.min(10,Math.max(0,v));saveCfg();document.getElementById('mvv').textContent=CFG.maxVotes?String(CFG.maxVotes):T('Sin límite');syncRulesMeta()};
      on('mvm',()=>setMv(CFG.maxVotes-1));on('mvp',()=>setMv(CFG.maxVotes+1));
      const setW=v=>{CFG.wolves=Math.min(20,Math.max(1,v));refreshRoles()};
      on('wm',()=>setW(CFG.wolves-1));on('wp',()=>setW(CFG.wolves+1));
      const setU=v=>{CFG.turn=Math.min(180,Math.max(0,v));saveCfg();document.getElementById('uv').textContent=CFG.turn?T('{n} s',{n:CFG.turn}):T('Sin límite');syncRulesMeta()};
      on('um',()=>setU(CFG.turn-15));on('up',()=>setU(CFG.turn+15));
      const setSt=v=>{CFG.stime=Math.min(120,Math.max(0,v));saveCfg();document.getElementById('st2v').textContent=CFG.stime?T('{n} s',{n:CFG.stime}):T('Sin límite');syncRulesMeta()};
      on('st2m',()=>setSt(CFG.stime-15));on('st2p',()=>setSt(CFG.stime+15));
      const setVt=v=>{CFG.vtime=Math.min(180,Math.max(0,v));saveCfg();document.getElementById('vt2v').textContent=CFG.vtime?T('{n} s',{n:CFG.vtime}):T('Sin límite');syncRulesMeta()};
      on('vt2m',()=>setVt(CFG.vtime-15));on('vt2p',()=>setVt(CFG.vtime+15));
      const setT=v=>{CFG.tmin=Math.min(15,Math.max(1,v));saveCfg();document.getElementById('tmv').textContent=T('{n} min',{n:CFG.tmin})};
      document.getElementById('tmv').textContent=T('{n} min',{n:CFG.tmin});
      on('tmm',()=>setT(CFG.tmin-1));on('tmp',()=>setT(CFG.tmin+1));
      if(SIM){
        on('b1',()=>addBots(1));on('b5',()=>addBots(5));
        document.getElementById('fa').onchange=ev=>{APP.FAST=ev.target.checked;setFastSpeech(APP.FAST)};
        document.getElementById('au').onchange=ev=>APP.AUTO=ev.target.checked;
      }
      refreshVoiceUI();
      document.getElementById('vs').onchange=ev=>setVoicePref(ev.target.value);
      on('vt',()=>{AMB.init();say(pick(lines().night),true)});
      const setR=d=>{const lbl=stepRate(d);document.getElementById('vrv').textContent=lbl;const nm=document.getElementById('nMeta');if(nm)nm.textContent=`${LANG.toUpperCase()} · ${lbl}`};
      on('vrm',()=>setR(-1));on('vrp',()=>setR(1));
      const refreshAudioUI=()=>{
        const el=document.getElementById('ast');if(!el)return;
        const st=AMB.status(),sp=el.querySelector('span');
        el.className='ast'+(st.started&&st.done===st.total?(st.ok===st.total?' ok':' warn'):'');
        sp.textContent=!st.started?T('Los sonidos se cargan al abrir o probar el audio.'):st.done<st.total?T('Cargando sonidos ({a}/{b})…',{a:st.ok,b:st.total}):st.ok===st.total?T('Sonidos listos ({a}/{b})',{a:st.ok,b:st.total}):T('Algunos sonidos no cargaron ({a}/{b})',{a:st.ok,b:st.total});
      };
      AMB.onStatus(refreshAudioUI);refreshAudioUI();
      const syncSMeta=()=>{const el=document.getElementById('sMeta');if(el)el.textContent=`${Math.round(AMB.getBedVol()*100)}% · ${Math.round(AMB.getFxVol()*100)}%`};
      document.getElementById('vb').oninput=ev=>{const v=+ev.target.value;document.getElementById('vbv').textContent=v+'%';AMB.setBedVol(v/100);syncSMeta()};
      document.getElementById('vf').oninput=ev=>{const v=+ev.target.value;document.getElementById('vfv').textContent=v+'%';AMB.setFxVol(v/100);syncSMeta()};
      on('fxT',()=>{AMB.init();AMB.fx('aullido');refreshAudioUI()});
      on('go',e=>{
        const err=setupText(setupIssue(ls().length,CFG.wolves,spList()));
        if(err)return document.getElementById('er').textContent=err;
        e.currentTarget.disabled=true;unlockAudio();
        hooks.startGame();
      });
    }
    const plEl=document.getElementById('pl');
    plEl.innerHTML=ls().map(x=>`<span class="chip ${x.online===false?'off':''}">${av(x.name)}${esc(x.name)}${x.bot?` <span class="tag">${T('bot')}</span>`:''}<button class="x" data-k="${x.id}" aria-label="${T('Sacar a {n}',{n:esc(x.name)})}">${ic('x')}</button></span>`).join('')||`<span class="sub">${T('Todavía no entró nadie. Compartí el código.')}</span>`;
    plEl.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const id=b.dataset.k;if(PL[id]?.bot||confirm(T('¿Sacar a {n} de la sala?',{n:PL[id]?.name})))put(`players/${id}`,null)});
    document.getElementById('cnt').textContent=ls().length;
    refreshRoles();
    return;
  }
  if(p==='roles'){
    $.innerHTML=`${phase('cards',T('Repartiendo roles'),`<p class="sub">${T('Cada jugador mira su carta en su celular y confirma.')}</p>`,{br:1})}<div class="cols"><div>${readyCard()}</div><div>${deckMini()}</div></div>${simView()}`;return;
  }
  if(p==='night'){
    const off=alive().filter(x=>x.online===false).map(x=>x.name);
    $.innerHTML=`<div class="nstage">${phase('moon',T('Noche {n}',{n:S.n||''}),msgP(S.msg),{br:1})}${turnBar()}
    ${off.length?`<div class="card warncard"><div class="ch"><span class="ch-l"><span class="ai warn">${ic('wifi')}</span><h2>${T('Sin conexión')}</h2></span><span class="badge warn">${off.length}</span></div><p class="sub">${esc(off.join(', '))}. ${T(APP.CFGR.turn?'Si no vuelven, su turno se omite al terminar el tiempo.':'Si no vuelven, la partida espera.')}</p></div>`:''}
    ${S.step||S.hunt?`<div class="hdock"><button class="btn alt" id="pz">${ic(APP.paused?'play':'pause')}${T(APP.paused?'Reanudar':'Pausar')}</button><button class="btn alt" id="sk">${T('Saltar este turno')}</button></div>`:''}
    </div>${simView()}`;
    on('pz',()=>hooks.togglePause());on('sk',()=>{APP.skip=true;ping()});return;
  }
  if(p==='day'){
    const A=alive(),V=A.filter(x=>!x.novote),nv=VOTE?Object.keys(VOTE.votes||{}).length:0;
    const off=V.filter(x=>x.online===false).length,slp=A.filter(x=>x.ready).length;
    const hasTmr=S.until||S.rem!=null,hasStmr=VOTE&&VOTE.status==='second'&&(S.suntil||S.srem!=null),hasVtmr=VOTE&&VOTE.status==='voting'&&(S.vuntil||S.vrem!=null);
    $.innerHTML=`${phase('sun',T('Día {n}',{n:S.n||''}),msgP(S.msg))}
    ${S.paused?pauseBanner():''}
    <div class="cols"><div>
    ${hasTmr?`<div class="card tmr"><div class="tmr-l"><span class="ai">${ic('clock')}</span><div><p class="eyebrow" style="margin:0">${T('Tiempo de debate')}${S.paused?` · <span class="tag">${T('En pausa')}</span>`:''}</p></div></div><b id="tmr"></b></div>${timeUp()}`:''}
    ${VOTE?`<div class="card votecard"><div class="ch"><span class="ch-l"><span class="ai">${ic('vote')}</span><p class="eyebrow" style="margin:0">${T(VOTE.status==='second'?'Pedido de votación':'Votación en curso')}</p></span>${hasStmr?`<span class="badge" id="stmr"></span>`:hasVtmr?`<span class="badge" id="vtmr"></span>`:''}</div><h2>${T('Votación contra {n}',{n:nm(VOTE.target)})}</h2>${msgP(vSay(),' sm')}${VOTE.status==='second'?'':`<p class="sub">${T('Votos: {a} de {b}.',{a:nv,b:V.length})}${off?' '+T('Sin conexión: {n} (no se los espera).',{n:off}):''}</p>`}${VOTE.status==='voting'?`<div class="bar lg"><i style="width:${100*nv/Math.max(1,V.length)}%"></i></div>${liveVotes()}<button class="btn alt" id="cl">${T('Cerrar votación con los votos actuales')}</button>`:`<button class="btn alt" id="cx">${T('Cancelar votación')}</button>`}</div>`:''}
    ${voteBars()}
    ${S.hunt?`<div class="card huntcard"><div class="ch"><span class="ch-l"><span class="ai warn">${ic('target')}</span><h2>${T('Último disparo')}</h2></span></div>${turnBar()}<button class="btn alt" id="sk">${T('Saltar disparo')}</button></div>`:''}
    <div class="card dayctrl"><div class="mzact"><button class="btn" id="zz" ${VOTE||S.hunt||S.paused?'disabled':''}>${ic('moon')}${T('Ir a dormir')}</button><button class="btn alt" id="pz">${ic(APP.paused?'play':'pause')}${T(APP.paused?'Reanudar':'Pausar')}</button></div>
    ${S.vleft===0&&!VOTE&&!S.hunt?`<div class="slpbar">${ic('vote')}<span>${T('Se alcanzó el límite de votaciones por hoy.')}</span></div>`:''}
    ${slp&&!VOTE&&!S.hunt?`<div class="slpbar">${ic('moon')}<span>${T('Quieren ir a dormir: {a} de {b}',{a:slp,b:A.length})}</span></div>`:''}</div>
    </div><div>
    <div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('users')}</span><h2>${T('Siguen en pie')}</h2></span><span class="badge">${A.length}</span></div><div class="chips">${A.map(x=>x.online===false&&!S.hunt?`<span class="chip off">${av(x.name)}${esc(shownName(x))}<button class="x" data-drop="${x.id}" aria-label="${T('Retirar a {n} por abandono',{n:esc(x.name)})}">${ic('x')}</button></span>`:chip(shownName(x),x.online===false?'off':'')).join('')}</div></div>
    ${fallen()}
    ${pubView()}
    ${S.sus?`<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('eyeoff')}</span><h2>${T('Sospechas de la noche')}</h2></span></div><p class="sub">${T('Lo que marcó el pueblo con los ojos cerrados: {s}',{s:esc(S.sus)})}</p></div>`:''}
    ${deckMini()}${simView()}
    </div></div>`;
    on('pz',()=>hooks.togglePause());on('sk',()=>{APP.skip=true;ping()});on('zz',()=>{APP.goSleep=true;ping()});
    on('cl',()=>{if(confirm(T('¿Cerrar la votación? Quien no votó cuenta como no a favor.'))){APP.closeV=true;ping()}});
    on('cx',()=>{put('vote',null);put('ballots',null)});
    $.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.drop,x=PL[id];if(!x||!x.alive||S.hunt)return;
      if(confirm(T(G('¿Retirar a {n} de la partida por abandono? Quedará eliminado.','¿Retirar a {n} de la partida por abandono? Quedará eliminada.',x.g||''),{n:x.name}))){APP.dropReq=id;ping()}
    });
    tickTimer();
    return;
  }
  if(p==='end'){
    $.innerHTML=`${phase('trophy',winText(S.winner),endMsg(),{cls:'win',br:1})}<div class="cols"><div>${rolesTable()}<div class="endact"><button class="btn" id="rm">${ic('repeat')}${T('Revancha')} <small>${T('(mismos jugadores)')}</small></button>${dlBtn()}</div></div><div>${chronView()}</div></div>`;
    on('rm',e=>{e.currentTarget.disabled=true;hooks.rematch()});on('dl',downloadChron);
  }
}
