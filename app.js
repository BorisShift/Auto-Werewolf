import {db,auth,APPCHECK_SITE_KEY,ref,set,get,update,onValue,onDisconnect,runTransaction,signInAnonymously,setPersistence,browserSessionPersistence} from "./firebase.js";
/* Las reglas del juego (fichas de rol, resolución de la noche, ganador, votación) viven en engine.js. */
import {R,LINKS,specials,maxCopies,actsIn,stepCfg,validChoice,nightSteps,tally,unanimous,isBlocked,seen,resolveNight,deathChain,kinOf,DAYFX,winner as winOf,voteResult,lynchOutcome,setupIssue,buildDeck,deckCount,fullDeck,minPlayers,balance,balanceLevel,encodeDeck,parseDeck} from "./engine.js";
/* Idiomas (i18n.js): T traduce textos de pantalla, RT da la ficha de un rol en el idioma de este celular,
   mk arma los mensajes que la mesa guarda en la base de datos y M los muestra en el idioma de cada celular. */
import {LANG,setLang,T,RT,rn,M,Min,otherLang,mk,setGender,G,lines,teamName,linkName,winText,setupText,rolesSummary} from "./i18n.js";
import {AMB} from "./audio.js";
import {unlockAudio,rateLabel,stepRate,setFastSpeech,rptSync,repeatLast,loadV,setVoicePref,refreshVoiceUI,say} from "./speech.js";
import {downloadChron as dlSummary} from "./summary.js";

/* ?test: cada pestaña es un jugador distinto (para probar en una sola computadora).
   ?sim: la mesa puede agregar bots que juegan solos, con narración rápida y autojuego opcionales. */
const QS=new URLSearchParams(location.search),TEST=QS.has('test'),SIM=QS.has('sim');
/* ?ver=ABCD: vista para el proyector. Solo lee lo público de la sala (fase, mensajes, jugadores, votación): no tiene controles, no habla y no ve roles secretos. */
const VER=(QS.get('ver')||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);let VIEW=false;
let FAST=SIM,AUTO=SIM;
setFastSpeech(FAST);

const $=document.getElementById('app');
{const d=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
 Object.defineProperty($,'innerHTML',{set(h){if($._h===h)return;$._h=h;d.set.call($,h)},get(){return d.get.call($)}})}
const clean=()=>[...document.body.childNodes].forEach(n=>{if(n.nodeType===3&&n.textContent.trim())n.remove()});
clean();
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
/* Pausas del narrador: en modo simulación con narración rápida se acortan mucho. */
const nap=ms=>sleep(FAST?ms*.12:ms);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const on=(id,f)=>{const e=document.getElementById(id);if(e)e.onclick=f};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const pickI=a=>Math.floor(Math.random()*a.length);

/* Las frases del narrador (noche, amanecer, debate, victoria) viven en i18n.js, en los dos idiomas. Las de cada rol, en su ficha.
   El motor de sonido vive en audio.js y la voz del narrador en speech.js. */

/* Datos de la sala:
   players/{uid}  público: nombre, vivo, conectado, listo, rol mostrado al morir (si la regla está activa), bot.
   secret/{uid}   privado: rol, manada (pack, mates), amante, info de la vidente, avisos, poder gastado, último objetivo.
   act/{uid}      acción nocturna; dact/{uid} acción de día. Solo las lee la mesa.
   sus/{uid}      sospechas de la grilla nocturna, solo las lee la mesa.
   pack/{uid}     voto de cada integrante de la manada en vivo, solo lo lee la manada.
   mem            memoria de la mesa: poderes gastados por rol, últimos objetivos, progreso de la noche y crónica en curso.
   cfg            opciones de la partida y roles en juego (sin dueños).
   reveal, chron  roles de todos y crónica completa: se publican al terminar.
   No hay índice público de salas: cada mesa recuerda en su dispositivo las que creó y borra las abandonadas (sweep). */
let code=null,me=null,isHost=false,S=null,PL={},SEC={},ACT={},DACT={},REV={},MEM={},SUS={},PACK={},CFGR={},CHRON=null,VOTE=null;
let picking=false,goSleep=false,skip=false,closeV=false,dropReq=null,paused=false,pauseHook=null,sel=[],dayPick=false,lv='',lastK='',plLoaded=false,secLoaded=false,cfgLoaded=false,packSub=false,balSub=false,VRAW=null,BAL={},susTxt='',memLoaded=false,showDeck=false;
/* pre = texto que el narrador todavía tiene que decir al empezar el día ('' si ya lo dijo, null si no hay nada preparado). */
let pre=null,dayEnd=null,dayRem=null,voteEnd=null,voteRem=null,voteAt=0,timerSaid=0,tickSaid=0,resAnim=0,resSeen=0,LOG=[],PUB=[],LOGH='',stepSeen={};
const CFG={wolves:1,roles:{vidente:1,doctor:1},docNoRepeat:true,timer:false,tmin:3,turn:45,vtime:0,reveal:false,openVote:false};
/* Roles de un mazo guardado, limpios: solo roles que existen y sin pasarse de las copias que admite cada uno. */
const cleanRoles=o=>{const r={};specials().forEach(k=>{const n=Math.min(maxCopies(k),Math.max(0,Math.floor(+(o||{})[k]||0)));if(n)r[k]=n});return r};
const okInt=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
/* La mesa recuerda en este dispositivo la última configuración (roles, lobos, reglas y tiempos) para la próxima sala. */
try{
  const o=JSON.parse(localStorage.getItem('aw-cfg')||'null');
  if(o&&typeof o==='object'){
    if(okInt(o.wolves,1,20))CFG.wolves=o.wolves;
    if(o.roles&&typeof o.roles==='object')CFG.roles=cleanRoles(o.roles);
    ['docNoRepeat','timer','reveal','openVote'].forEach(k=>{if(typeof o[k]==='boolean')CFG[k]=o[k]});
    if(okInt(o.tmin,1,15))CFG.tmin=o.tmin;
    if(okInt(o.turn,0,180))CFG.turn=o.turn;
    if(okInt(o.vtime,0,180))CFG.vtime=o.vtime;
  }
}catch(e){}
const saveCfg=()=>{try{localStorage.setItem('aw-cfg',JSON.stringify(CFG))}catch(e){}};
const OLD=432e5; /* 12 horas: una sala más vieja se considera abandonada. */
const ST=(()=>{try{return TEST?sessionStorage:localStorage}catch(e){return null}})();
const sv=()=>{try{ST.setItem('aw-session',JSON.stringify({code,isHost,t:Date.now()}))}catch(e){}};
const ld=()=>{try{const o=JSON.parse(ST.getItem('aw-session'));return o&&Date.now()-o.t<432e5?o:null}catch(e){return null}};
const forget=()=>{try{ST.removeItem('aw-session')}catch(e){}};
const W=[];
let botT=0;
const ping=()=>{W.slice().forEach(f=>f());if(SIM&&isHost){clearTimeout(botT);botT=setTimeout(botTick,120)}};
const until=fn=>new Promise(r=>{const c=()=>{if(fn()){const i=W.indexOf(c);if(i>=0)W.splice(i,1);r()}};W.push(c);c()});
const put=(p,v)=>set(ref(db,`rooms/${code}/${p}`),v);
/* Las transacciones de la votación pueden abortarse si llega otro voto al mismo tiempo: no es un error. */
const voteTx=f=>runTransaction(ref(db,`rooms/${code}/vote`),f).catch(()=>{});
const P=id=>PL[id]?{id,...PL[id],...(SEC[id]||{})}:null;
const ls=()=>Object.keys(PL).map(P);
const alive=()=>ls().filter(p=>p.alive);
const nm=id=>esc(PL[id]?.name);
const winner=()=>winOf(ls());
const arr=v=>!v?[]:Array.isArray(v)?v.filter(x=>x!=null):Object.keys(v).sort((a,b)=>a-b).map(k=>v[k]);
/* Contexto que reciben las fichas para decidir a quién puede elegir cada jugador. */
const ctxOf=p=>({mates:p.mates||[],kin:p.kin||[],last:p.last,noRepeat:!!CFGR.docNoRepeat,dead:ls().filter(x=>!x.alive)});
/* ¿Ya gastó todas sus acciones de un solo uso (por ejemplo, las dos pociones de la Bruja)? */
const exhausted=(nc,spent)=>!!(nc&&nc.charges&&nc.charges.every(c=>(spent||{})[c]));
/* Lista de roles especiales elegidos en el lobby, con repeticiones (CFG.roles guarda cuántas copias de cada uno). */
const spOf=r=>specials().flatMap(k=>Array((r||{})[k]||0).fill(k));
const spList=()=>spOf(CFG.roles);
/* Nombre con el rol revelado (si se mostró al morir o al sobrevivir a una votación). */
const shownName=x=>x.name+(x.shown&&R[x.shown]?` · ${rn(x.shown,x.g)}`:'');
/* Monograma de un rol: moneda con sus iniciales, del color de su bando (reemplaza a los emojis). */
const emb=(k,sz='')=>{const r=RT(k);return r?`<span class="emb ${r.team}${sz?' '+sz:''}" aria-hidden="true">${esc(r.abbr||r.n[0])}</span>`:''};
const packNames=ex=>ls().filter(x=>R[x.role]?.pack&&x.id!==ex&&x.alive).map(x=>x.name);
/* Nombres de uno o dos objetivos, como lista (el mensaje los une con "y" / "and"). */
const nmA=t=>(Array.isArray(t)?t:t?[t]:[]).map(i=>PL[i]?.name||'?');
/* Textos del turno en el que actúa un rol (los propios, o los del turno al que se suma, como el Lobo vidente con la manada). */
const stepTxt=(role,step)=>{const r=R[role];return RT(r&&r.night&&(r.night.step||role)===step?role:step)?.night};
/* Selector de idioma (Español / English). */
const langSw=(cls='')=>`<div class="lang ${cls}" role="group" aria-label="Idioma / Language">${[['es','Español'],['en','English']].map(([k,l])=>`<button type="button" data-lang="${k}" aria-pressed="${LANG===k}">${l}</button>`).join('')}</div>`;
/* Subtítulos de traducción (cada celular decide): debajo de lo que dice el narrador aparece lo mismo en el otro idioma.
   Pensado para clases de idiomas: se escucha en inglés y, si hace falta, se lee en español (o al revés). */
let BIL=false;try{BIL=localStorage.getItem('aw-bil')==='1'}catch(e){}
const bilSw=()=>`<label class="bil"><input type="checkbox" data-bil${BIL?' checked':''}><span>${T('Mostrar debajo la traducción al {l}',{l:T(otherLang()==='en'?'inglés':'español')})}</span></label>`;
/* Trato del jugador (jugador / jugadora): 'm', 'f' o '' (sin elegir). Se recuerda en el celular y se guarda en players/{id}/g.
   Lo usa la mesa al armar los mensajes (g) para que el narrador diga "eliminada" o "she". Detalles en i18n.js. */
let GEN='';try{const g=localStorage.getItem('aw-trato');if(g==='m'||g==='f')GEN=g}catch(e){}
const myG=()=>(PL[me]&&PL[me].g)||GEN;
const genSw=(lbl=true)=>`<div class="gsw">${lbl?`<span>${T('El narrador me nombra como')}</span>`:''}<div class="lang l sm" role="group" aria-label="${T('El narrador me nombra como')}">${[['m','Jugador'],['f','Jugadora']].map(([k,l])=>`<button type="button" data-g="${k}" aria-pressed="${myG()===k}">${T(l)}</button>`).join('')}</div><button type="button" class="more" data-gq>${T('¿Qué cambia?')}</button></div>`;
/* Tocar la opción elegida la deja sin elegir. En la sala de espera se guarda también en la sala. */
function pickGender(k){
  const g=myG()===k?'':k;GEN=g;try{localStorage.setItem('aw-trato',g)}catch(e){}
  document.querySelectorAll('button[data-g]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.g===g)));
  if(code&&!isHost&&PL[me]&&S?.phase==='lobby')set(ref(db,`rooms/${code}/players/${me}/g`),g||null).catch(()=>{});
}
function genderSheet(){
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
/* Mensaje del narrador, con su traducción debajo si este celular la pidió. */
const msgP=(x,c='')=>{const a=M(x);if(!a)return '';return `<p class="msg${c}">${esc(a)}</p>${BIL?`<p class="msg tr${c}" lang="${otherLang()}">${esc(Min(x,otherLang()))}</p>`:''}`};
/* Traducción de un aviso privado (resultado de una investigación, nota de la carta). */
const trS=x=>BIL&&x?`<span class="trs" lang="${otherLang()}">${esc(Min(x,otherLang()))}</span>`:'';
/* Textos fijos del HTML que no se redibujan con la pantalla. */
function staticText(){document.getElementById('off').innerHTML=`<span>${T('Sin conexión.')}</span> ${T('Reconectando… No cierres la app.')}`}
/* Segundos por turno nocturno (en simulación rápida, como mucho 5). */
const turnLimit=()=>CFGR.turn?(FAST?Math.min(CFGR.turn,5):CFGR.turn):0;
/* Crónica: cada evento se guarda en mem/log para sobrevivir a un reinicio de la mesa y se publica entero al final. */
/* t y LOGH son mensajes (mk): cada celular los arma en su idioma al mostrar la crónica. */
function log(t){if(!isHost)return;const l=LOG[LOG.length-1];if(l&&JSON.stringify(l.h)===JSON.stringify(LOGH)&&JSON.stringify(l.t)===JSON.stringify(t))return;const e={h:LOGH,t};LOG.push(e);put(`mem/log/${LOG.length-1}`,e).catch(()=>{})}
/* Historial público (solo hechos conocidos por todos: muertes, votaciones, abandonos): se muestra desplegable durante el día. */
function pubLog(t){if(!isHost)return;const l=PUB[PUB.length-1];if(l&&JSON.stringify(l.h)===JSON.stringify(LOGH)&&JSON.stringify(l.t)===JSON.stringify(t))return;const e={h:LOGH,t};PUB.push(e);put(`mem/pub/${PUB.length-1}`,e).catch(()=>{})}

/* ---------- Pantalla encendida y audio (mesa) ---------- */
/* Pantalla siempre encendida: la mesa y el proyector mientras estén en una sala; los celulares solo con la partida en curso
   (en la sala de espera y al final se apagan normalmente, para cuidar la batería). El navegador suelta el bloqueo al
   cambiar de pestaña o bloquear el teléfono: se vuelve a pedir al volver y, por si el navegador exige un toque, al tocar la pantalla. */
let wl=null,wlAsk=false;
const wantAwake=()=>!!code&&(isHost||VIEW||(!!S&&S.phase!=='lobby'&&S.phase!=='end'));
async function keepAwake(){
  if(wl||wlAsk||!('wakeLock' in navigator)||document.visibilityState!=='visible')return;
  wlAsk=true;
  try{wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}catch(e){}
  wlAsk=false;
  if(wl&&!wantAwake())syncAwake();
}
function syncAwake(){if(wantAwake())keepAwake();else if(wl){const w=wl;wl=null;w.release().catch(()=>{})}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncAwake()});
document.addEventListener('pointerdown',()=>{if(!wl&&wantAwake())keepAwake()},{passive:true});

/* Aviso de conexión: aparece si se pierde la conexión con el servidor más de 2 segundos (así no parpadea al arrancar
   ni con cortes mínimos) y se va solo al reconectar. Lo ven los jugadores y también la mesa. */
let offT=0;
function conn(ok){
  const el=document.getElementById('off');
  clearTimeout(offT);
  if(ok)el.classList.remove('on');
  else offT=setTimeout(()=>el.classList.add('on'),2000);
}
window.addEventListener('offline',()=>{if(code)conn(false)});

function listen(){
  const b=`rooms/${code}`,L=(p,f)=>onValue(ref(db,b+p),f,e=>console.warn('Sin acceso a',p,e.message));
  const o=ref(db,b+`/players/${me}/online`);
  onValue(ref(db,'.info/connected'),x=>{
    const ok=!!x.val();conn(ok);
    if(ok&&!isHost&&!VIEW){onDisconnect(o).set(false);set(o,true).catch(()=>{})}
  });
  L('/s',x=>{if(!x.exists()){if(!isHost)leave(T('La mesa cerró la sala.'),true);return}S=x.val();draw();ping()});
  L('/players',x=>{PL=x.val()||{};plLoaded=true;draw();ping()});
  /* Votos secretos: cada voto va a ballots/{uid} con el "at" de la votación. Solo lo leen quien votó y la mesa;
     con la regla de votación a la vista, todos. VOTE.votes se arma acá juntando los votos de la votación actual. */
  const mergeVote=()=>{VOTE=VRAW?{...VRAW,votes:Object.fromEntries(Object.entries(BAL).filter(([,x])=>x&&x.at===VRAW.at).map(([id,x])=>[id,x.v]))}:null};
  const allBal=()=>{if(balSub)return;balSub=true;onValue(ref(db,b+'/ballots'),x=>{BAL=x.val()||{};mergeVote();draw();ping()},()=>{balSub=false;BAL={};mergeVote();draw()})};
  L('/cfg',x=>{CFGR=x.val()||{};cfgLoaded=true;if(CFGR.openVote&&!isHost)allBal();draw()});
  if(isHost){
    L('/secret',x=>{SEC=x.val()||{};secLoaded=true;draw();ping()});
    L('/act',x=>{ACT=x.val()||{};ping()});
    L('/dact',x=>{DACT=x.val()||{};ping()});
    L('/mem',x=>{MEM=x.val()||{};memLoaded=true;ping()});
    L('/sus',x=>{SUS=x.val()||{};ping()});
    allBal();
  }else if(!VIEW){
    L(`/ballots/${me}`,x=>{if(!balSub){BAL={[me]:x.val()};mergeVote();draw()}});
    /* El canal de la manada solo se puede leer siendo parte de ella: se abre cuando el rol pasa a ser de la manada. */
    L(`/secret/${me}`,x=>{SEC={[me]:x.val()||{}};if(SEC[me].pack&&!packSub){packSub=true;onValue(ref(db,b+'/pack'),y=>{PACK=y.val()||{};draw()},()=>{packSub=false;PACK={}})}draw()});
    L(`/act/${me}`,x=>{ACT={[me]:x.val()};draw()});
    L(`/dact/${me}`,x=>{DACT={[me]:x.val()};draw()});
    L(`/sus/${me}`,x=>{SUS={[me]:x.val()||{}};draw()});
  }
  L('/reveal',x=>{REV=x.val()||{};draw()});
  L('/chron',x=>{CHRON=x.val();draw()});
  L('/vote',x=>{
    VRAW=x.val();mergeVote();if(!VOTE||VOTE.status!=='voting')closeV=false;
    draw();ping();
    const k=VOTE?VOTE.status+VOTE.target+(VOTE.at||''):'';
    if(isHost&&k!==lv){
      lv=k;
      if(VOTE&&VOTE.status==='voting'){
        AMB.fx('votacion');
        if(CFGR.vtime&&voteAt!==VOTE.at){
          voteAt=VOTE.at;
          if(paused){voteRem=CFGR.vtime*1000;voteEnd=null;put('s/vrem',voteRem).catch(()=>{})}
          else{voteEnd=Date.now()+CFGR.vtime*1000;voteRem=null;put('s/vuntil',voteEnd).catch(()=>{})}
        }
      }else if(!VOTE&&(voteEnd||voteRem!=null||voteAt)){
        voteEnd=null;voteRem=null;voteAt=0;
        if(S&&S.phase==='day')update(ref(db,`rooms/${code}/s`),{vuntil:null,vrem:null}).catch(()=>{});
      }
      if(VOTE)say(vSay());
    }
  });
}

/* ---------- Componentes visuales ---------- */
let card=false,cardT=0,cardAt=0;
/* Íconos de línea (SVG, heredan el color del texto). */
const IC={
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
  play:'<polygon points="6,4 20,12 6,20"/>'
};
const ic=k=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[k]||''}</svg>`;
const av=n=>`<span class="av">${esc((n||'?').trim().charAt(0).toUpperCase())}</span>`;
/* Encabezado de cada pantalla: ícono en anillo, título y bajada. */
const phase=(k,t,sub='',o={})=>`<div class="ph${o.cls?' '+o.cls:''}"><span class="phi${o.br?' br':''}">${ic(k)}</span><h1>${t}</h1>${sub}</div>`;
const chip=(t,c='')=>`<span class="chip ${c}">${av(t)}${esc(t)}</span>`;
const tiles=c=>`<div class="code">${[...c].map(x=>`<b>${x}</b>`).join('')}</div>`;
const rolesTable=()=>`<div class="card"><h2>${T('Roles de la partida')}</h2>${ls().map(x=>{const r=RT(REV[x.id]);return `<div class="rowl"><span${x.alive?'':' style="opacity:.55"'}>${esc(x.name)}${x.alive?'':` <span class="tag">${T(G('eliminado','eliminada',x.g||''))}</span>`}</span><b>${r?`${emb(REV[x.id],'sm')} ${esc(rn(REV[x.id],x.g))}`:'…'}</b></div>`}).join('')}</div>`;
const endMsg=()=>S.msg?msgP(S.msg,' c'):'';
/* La animación de la carta corre solo en los primeros instantes tras abrirla o cerrarla; si la pantalla se redibuja después, se muestra quieta. */
function openCard(v){
  card=v;cardAt=Date.now();clearTimeout(cardT);
  if(v)cardT=setTimeout(()=>{if(!dayPick)openCard(false)},8000);
  setTimeout(draw,750);draw();
}
/* Resultado de la última votación en barras (a favor, en contra, sin votar). */
function voteBars(){
  const r=S.res;if(!r)return '';
  if(r.at!==resAnim){resAnim=r.at;resSeen=Date.now();setTimeout(draw,1300)}
  const tot=Math.max(1,r.yes+r.no+r.miss),an=Date.now()-resSeen<1200;
  const row=(l,v,c)=>`<span>${l}</span><div class="bar ${c}"><i style="width:${100*v/tot}%"></i></div><b>${v}</b>`;
  return `<div class="card"><p class="eyebrow">${T('Resultado de la votación')}</p><h2>${T('Votación contra {n}',{n:esc(r.t)})}</h2><div class="vr${an?' an':''}">${row(T('A favor'),r.yes,'')}${row(T('En contra'),r.no,'no')}${r.miss?row(T('Sin votar'),r.miss,'ms'):''}</div>${r.yn?voteNames(arr(r.yn),arr(r.nn)):''}<p class="verdict c">${T(r.out?G('{n} fue eliminado','{n} fue eliminada',r.g||''):'{n} se salva',{n:esc(r.t)})}</p></div>`;
}
/* Votación a la vista (regla opcional): nombres de quienes votaron a favor y en contra. Sin la regla, solo se ven las cantidades. */
function voteNames(yes,no){
  const col=(t,l,c)=>`<div><h3>${t} (${l.length})</h3><div class="chips">${l.length?l.map(n=>`<span class="chip np${c}">${esc(n)}</span>`).join(''):`<span class="sub">${T('Nadie')}</span>`}</div></div>`;
  return `<div class="vn">${col(T('A favor'),yes,'')}${col(T('En contra'),no,' off')}</div>`;
}
function liveVotes(){
  if(!CFGR.openVote||!VOTE||VOTE.status!=='voting')return '';
  const vs=VOTE.votes||{},by=v=>Object.keys(vs).filter(id=>vs[id]===v&&PL[id]).map(id=>PL[id].name);
  return voteNames(by(1),by(0));
}
/* Barra del tiempo por turno: se calcula desde que este dispositivo vio el turno, así no importa si los relojes difieren. */
function turnBar(){
  if(!S)return '';
  if(S.paused)return pauseBanner();
  if(!S.tl||!S.key)return '';
  const t0=stepSeen[S.key]||(stepSeen[S.key]=Date.now()),rem=Math.max(0,S.tl-(Date.now()-t0)/1000);
  return `<div class="bar tb"><i style="width:${Math.round(100*rem/S.tl)}%;animation:drain ${rem.toFixed(1)}s linear forwards"></i></div>`;
}
/* Roles en juego (cuántos de cada uno, sin decir quién los tiene). */
function deckView(){
  const d=CFGR.deck;if(!d)return '';
  return `<div class="card"><div class="ch"><h2>${T('Roles en juego')}</h2></div>${Object.entries(d).filter(([k])=>R[k]).map(([k,c])=>`<div class="deckr">${emb(k)}<div><b>${esc(rn(k))}${c>1?` ×${c}`:''}</b><p class="sub">${esc(RT(k).desc)} <button class="more" data-info="${k}">${T('Ver reglas')}</button></p></div></div>`).join('')}</div>`;
}
const deckMini=()=>CFGR.deck?`<div class="card"><p class="eyebrow">${T('Roles en juego')}</p><div class="deckmini">${Object.entries(CFGR.deck).filter(([k])=>R[k]).map(([k,c])=>`<span>${emb(k,'sm')} ${esc(rn(k))}${c>1?` ×${c}`:''}</span>`).join('')}</div></div>`:'';
/* Caídos: si la regla de revelar está activa, con su rol. */
function fallen(){
  const D=ls().filter(x=>!x.alive);if(!D.length)return '';
  return `<div class="card"><div class="ch"><h2>${T('Eliminados')}</h2><span class="badge">${D.length}</span></div><div class="chips">${D.map(x=>chip(shownName(x),'off')).join('')}</div></div>`;
}
/* Tarjeta de progreso durante el reparto de roles: muestra cuántos confirmaron y quiénes faltan. */
function readyCard(){
  const L=ls(),pend=L.filter(x=>!x.ready),r=L.length-pend.length,n=L.length;
  return `<div class="card"><div class="ch"><h2>${T('Listos')}</h2><span class="badge">${T('{r} de {n}',{r,n})}</span></div><div class="bar"><i style="width:${n?100*r/n:0}%"></i></div>${pend.length?`<p class="eyebrow" style="margin:14px 0 8px">${T('Faltan confirmar')}</p><div class="chips">${pend.map(x=>chip(x.name,x.online===false?'off':'')).join('')}</div>`:''}</div>`;
}
/* Historial público desplegable durante el día (solo anuncios públicos, sin secretos). */
function pubView(){
  const L=arr(S&&S.pub);if(!L.length)return '';
  const g=[];L.forEach(e=>{const k=JSON.stringify(e.h);if(!g.length||g[g.length-1].k!==k)g.push({k,h:e.h,t:[]});g[g.length-1].t.push(e.t)});
  return `<div class="card chron"><details><summary>${T('Historial de la partida')} <span class="badge" style="margin-left:6px">${L.length}</span></summary>${g.map(x=>`<p class="eyebrow" style="margin:12px 0 4px">${esc(M(x.h))}</p><ul>${x.t.map(t=>`<li>${esc(M(t))}${trS(t)}</li>`).join('')}</ul>`).join('')}</details></div>`;
}
const pauseBanner=()=>S&&S.paused?`<div class="card c" style="padding:12px 16px"><span class="tag">${T('Partida en pausa')}</span><p class="sub" style="margin:6px 0 0">${T('La mesa pausó la partida.')}</p></div>`:'';
/* Crónica final agrupada por noche y día. */
function chronView(){
  const L=arr(CHRON);if(!L.length)return '';
  /* Cada entrada es un mensaje de la mesa ({h: encabezado, t: texto}): se arma en el idioma de este celular. */
  const g=[];L.forEach(e=>{const k=JSON.stringify(e.h);if(!g.length||g[g.length-1].k!==k)g.push({k,h:e.h,t:[]});g[g.length-1].t.push(e.t)});
  return `<div class="card chron"><h2>${T('Crónica de la partida')}</h2>${g.map(x=>`<details open><summary>${esc(M(x.h))}</summary><ul>${x.t.map(t=>`<li>${esc(M(t))}${trS(t)}</li>`).join('')}</ul></details>`).join('')}</div>`;
}
/* Modo simulación: la mesa ve todos los roles para poder verificar lo que pasa. */
const simView=()=>SIM?`<div class="card sim"><div class="ch"><h2>${T('Vista de prueba')}</h2><span class="tag">${T('simulación')}</span></div>${ls().map(x=>`<div class="rowl"><span${x.alive?'':' style="opacity:.5"'}>${esc(x.name)}${x.bot?` <span class="tag">${T('bot')}</span>`:''}</span><b>${R[x.role]?`${emb(x.role,'sm')} ${esc(rn(x.role,x.g))}`:'—'}</b></div>`).join('')}</div>`:'';
/* Temporizador de debate: solo en la mesa, se actualiza dos veces por segundo sin redibujar la pantalla. */
let timerDrawn=null;
/* Lo que dice el narrador sobre la votación en curso (también se muestra en las tarjetas, con su traducción). */
const vSay=()=>VOTE?(VOTE.status==='second'?mk('vcall',{o:PL[VOTE.opener]?.name||'?',t:PL[VOTE.target]?.name||'?'}):mk('vopen',{t:PL[VOTE.target]?.name||'?'})):null;
/* Aviso de fin del debate, debajo del reloj. */
const timeUp=()=>S.until&&!S.paused&&Date.now()>=S.until&&!VOTE?msgP(mk('dtime'),' sm'):'';
function fmtClock(r){const s=Math.ceil(r/1000);return r?`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`:T('¡Tiempo!')}
function tickTimer(){
  if(!S||S.phase!=='day')return;
  const ve=document.getElementById('vtmr');
  if(ve&&(S.vuntil||S.vrem!=null)){
    const vr=S.paused?(S.vrem||0):Math.max(0,(S.vuntil||0)-Date.now());
    ve.textContent=S.paused?`${T('En pausa')} (${Math.ceil(vr/1000)} s)`:T('Quedan {s} s',{s:Math.ceil(vr/1000)});
    if(isHost&&!S.paused&&S.vuntil&&!vr&&VOTE&&VOTE.status==='voting'&&!closeV){closeV=true;ping()}
  }
  if(!(isHost||VIEW)||(!S.until&&S.rem==null))return;
  const el=document.getElementById('tmr');
  if(S.paused){
    if(el){el.textContent=fmtClock(S.rem||0);el.parentElement.classList.remove('low')}
    return;
  }
  if(!S.until)return;
  const r=Math.max(0,S.until-Date.now());
  if(el){el.textContent=fmtClock(r);el.parentElement.classList.toggle('low',r<30000)}
  if(!r&&timerDrawn!==S.until){timerDrawn=S.until;draw()}
  if(!isHost)return;
  if(r>0&&r<=30000&&tickSaid!==S.until){tickSaid=S.until;AMB.fx('reloj')}
  if(!r&&timerSaid!==S.until&&!VOTE){timerSaid=S.until;say(mk('dtime'))}
}
/* Pausa / reanudación de la partida (mesa): congela el reloj de debate, el de votación y el turno nocturno. */
function togglePause(){
  if(!isHost||!S)return;
  paused=!paused;
  if(pauseHook){pauseHook();ping();return}
  if(S.phase==='day'){
    if(paused){
      if(dayEnd){dayRem=Math.max(0,dayEnd-Date.now());dayEnd=null}
      if(voteEnd){voteRem=Math.max(0,voteEnd-Date.now());voteEnd=null}
      update(ref(db,`rooms/${code}/s`),{paused:true,until:null,rem:dayRem,vuntil:null,vrem:voteRem}).catch(()=>{});
    }else{
      if(dayRem!=null){dayEnd=Date.now()+dayRem;dayRem=null}
      if(voteRem!=null&&VOTE&&VOTE.status==='voting'){voteEnd=Date.now()+voteRem;voteRem=null}else voteRem=null;
      update(ref(db,`rooms/${code}/s`),{paused:null,until:dayEnd||null,rem:null,vuntil:voteEnd||null,vrem:null}).catch(()=>{});
    }
    ping();
  }
}
setInterval(tickTimer,500);
/* Pantalla de muertes en la mesa: fundido a negro, nombres en grande y el narrador lo anuncia. */
/* more: es una pantalla posterior a la primera (por ejemplo, tras el disparo del Cazador). */
async function showDeaths(list,speech,more=false){
  const el=document.getElementById('dth');
  el.innerHTML=`<div><p class="dt-k">${T(more?(list.length>1?'Además cayeron':'Además cayó'):(list.length>1?'Esta noche cayeron':'Esta noche cayó'))}</p>${list.map((d,i)=>{const s=M(d.text);let c=s.startsWith(d.name)?s.slice(d.name.length).trim():s;c=c.charAt(0).toUpperCase()+c.slice(1);return `<h1 class="dt-n" style="animation-delay:${i*1.4}s">${esc(d.name)}</h1><p class="dt-c" style="animation-delay:${i*1.4+.6}s">${esc(c)}</p>`}).join('')}</div>`;
  el.hidden=false;void el.offsetWidth;el.classList.add('on');AMB.fx('muerte');
  await nap(500);await say(speech);await nap(1000);
  el.classList.remove('on');await sleep(FAST?200:950);el.hidden=true;el.innerHTML='';
}

/* Hoja con las reglas completas de un rol: cómo juega y sus casos especiales. La usan la mesa y los jugadores. */
function openRole(k){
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
/* Cambiar el nombre en la sala de espera (por ejemplo, antes de una revancha). Va en la hoja para que no se borre al redibujar. */
function renameSheet(){
  const el=document.getElementById('sheet'),cur=PL[me]?.name||'';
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
    if(S?.phase!=='lobby')return er.textContent=T('La partida ya empezó: el nombre se puede cambiar solo en la sala de espera.');
    if(ls().some(x=>x.id!==me&&x.name.toLowerCase()===n.toLowerCase()))return er.textContent=T('Ese nombre ya está en la sala. Elegí otro.');
    try{await set(ref(db,`rooms/${code}/players/${me}/name`),n);close()}catch(e){er.textContent=T('No se pudo guardar. Revisá tu conexión.')}
  };
  document.addEventListener('keydown',kd);el.onclick=e=>{if(e.target===el)close()};
  on('rnS',save);on('rnX',close);const i=document.getElementById('rnI');i.focus();i.select();
}
const bindInfo=root=>(root||$).querySelectorAll('[data-info]').forEach(b=>b.onclick=ev=>{ev.stopPropagation();openRole(b.dataset.info)});

/* ---------- QR para entrar ----------
   La mesa muestra un QR con el link de la app y el código de la sala (?sala=ABCD): al escanearlo, el celular abre la app
   con el código ya escrito y solo falta el nombre. La librería del QR se descarga solo en la mesa, la primera vez.
   Si no carga (sin internet), simplemente no aparece el QR y se entra con el código como siempre. */
let qrLib=null;
const loadQR=()=>qrLib||(qrLib=new Promise((res,rej)=>{
  const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  s.onload=()=>window.qrcode?res(window.qrcode):rej();s.onerror=()=>{qrLib=null;rej()};document.head.appendChild(s);
}));
const viewURL=()=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('ver',code);return u.toString()};
const joinURL=()=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('sala',code);return u.toString()};
const deckURL=(w,r,name='')=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('mazo',encodeDeck(w,r,name));return u.toString()};
/* Mazo compartido por enlace (?mazo=...): se aplica a CFG al abrir la app y se saca de la dirección. */
const SHARED_DECK=(()=>{
  const raw=QS.get('mazo');if(!raw)return null;
  try{const u=new URL(location.href);u.searchParams.delete('mazo');history.replaceState(null,'',u)}catch(e){}
  const d=parseDeck(raw);if(!d)return null;
  CFG.wolves=d.wolves;CFG.roles=cleanRoles(d.roles);saveCfg();
  return d;
})();
function showQR(){
  loadQR().then(qrcode=>{
    const el=document.getElementById('qr');if(!el||!code)return;
    const g=qrcode(0,'M');g.addData(joinURL());g.make();
    el.innerHTML=g.createSvgTag({cellSize:4,margin:0,scalable:true});
  }).catch(()=>{});
}
/* Código que llegó por el QR: se escribe solo en la pantalla de inicio. Se saca de la dirección para que no quede pegado. */
const SALA=(QS.get('sala')||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);
if(SALA){try{const u=new URL(location.href);u.searchParams.delete('sala');history.replaceState(null,'',u)}catch(e){}}

/* ---------- Inicio ---------- */
const newCode=()=>Array.from({length:4},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random()*24)]).join('');
function home(err=''){
  if(!err){try{err=sessionStorage.getItem('aw-msg')||'';sessionStorage.removeItem('aw-msg')}catch(e){}}
  document.body.dataset.ph='night';
  $.innerHTML=`<div class="home"><div class="hero"><h1>Auto-Werewolf</h1>${SIM?`<p class="sub"><span class="tag">${T('Modo simulación')}</span></p>`:''}</div>
  ${langSw()}<div class="center">${bilSw()}</div>
  <div class="card"><h2>${T('Unirme a una sala')}</h2><p class="sub">${T('Pedile el código a quien tenga la mesa.')}</p>
  <label class="fl" for="c">${T('Código de sala')}</label><input id="c" class="codein" placeholder="${T('4 letras')}" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false">
  <label class="fl" for="n">${T('Tu nombre')}</label><input id="n" placeholder="${T('Cómo te van a llamar')}" maxlength="16" autocomplete="nickname">
  ${genSw()}<div class="err">${esc(err)}</div><button class="btn" id="jn">${T('Entrar a la sala')}</button></div>
  <div class="sep">${T('o')}</div>
  ${SHARED_DECK?`<div class="card" style="margin-bottom:4px"><p class="eyebrow" style="margin:0 0 4px">${SHARED_DECK.name?T('Mazo cargado desde el enlace: «{n}»',{n:esc(SHARED_DECK.name)}):T('Mazo cargado desde el enlace')}</p><p class="sub" style="margin:0">${esc(presetSummary(SHARED_DECK))}</p></div>`:''}
  <button class="btn alt" id="mk">${T('Crear sala en este dispositivo')} <small>${T('(mesa)')}</small></button>
  <div class="center" id="insb"></div>
  ${APPCHECK_SITE_KEY?`<p class="rcn">${T('Protegido por reCAPTCHA de Google:')} <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">${T('Privacidad')}</a> · <a href="https://policies.google.com/terms" target="_blank" rel="noopener">${T('Condiciones')}</a></p>`:''}</div>`;
  on('mk',async e=>{
    e.currentTarget.disabled=true;unlockAudio();keepAwake();
    /* Si el código ya está en uso, las reglas rechazan la escritura y se prueba con otro. */
    for(let i=0;i<6&&!code;i++){const c=newCode();try{await set(ref(db,`rooms/${c}`),{host:me,createdAt:Date.now(),s:{phase:'lobby'}});code=c}catch(err){}}
    if(!code)return home(T('No se pudo crear la sala. Revisá tu conexión.'));
    isHost=true;sv();listen();
    sweep();
  });
  on('jn',async e=>{
    const btn=e.currentTarget,c=document.getElementById('c').value.trim().toUpperCase(),n=document.getElementById('n').value.trim();
    if(c.length!==4||!n)return home(T('Escribí el código de 4 letras y tu nombre.'));
    btn.disabled=true;
    try{
      const s=await get(ref(db,`rooms/${c}/s`));
      if(!s.exists())return home(T('No existe esa sala.'));
      const ps=(await get(ref(db,`rooms/${c}/players`))).val()||{};
      if(!ps[me]){
        if(s.val().phase!=='lobby')return home(T('Esa partida ya empezó. Solo se puede volver a entrar desde el mismo celular y navegador con el que se jugaba.'));
        if(Object.values(ps).some(p=>p.name.toLowerCase()===n.toLowerCase()))return home(T('Ese nombre ya está en la sala. Elegí otro.'));
        await set(ref(db,`rooms/${c}/players/${me}`),{name:n,alive:true,ready:false,...(GEN?{g:GEN}:{})});
      }
      code=c;sv();listen();
    }catch(err){home(T('No se pudo entrar a la sala. Revisá el código y tu conexión.'))}
  });
  /* Llegó por el QR: el código ya está escrito, solo falta el nombre. */
  if(SALA){const c=document.getElementById('c');if(c&&!c.value){c.value=SALA;document.getElementById('n').focus()}}
  refreshInstall();
}

/* ---------- Instalación como app (PWA) ----------
   Android/Chrome/Edge: el navegador avisa que se puede instalar y mostramos un botón.
   iPhone/iPad: Safari no tiene ese aviso, así que se explica cómo hacerlo a mano. Instalada, no se muestra nada. */
let installEv=null;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function refreshInstall(){
  const el=document.getElementById('insb');if(!el)return;
  el.innerHTML=standalone()?'':installEv?`<button class="linkb" id="ins">${ic('download')}${T('Instalar como app')}</button>`:isIOS?`<p class="sub c" style="margin-top:18px;font-size:13.5px">${T('Para instalarla como app: tocá Compartir y después “Agregar a inicio”.')}</p>`:'';
  on('ins',async()=>{const ev=installEv;installEv=null;refreshInstall();try{await ev.prompt()}catch(e){}});
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEv=e;refreshInstall()});
window.addEventListener('appinstalled',()=>{installEv=null;refreshInstall()});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Service worker',e));

/* ---------- Pantalla de la mesa ---------- */
/* ---------- Selector de roles del lobby ----------
   Tres secciones desplegables por bando, con una tarjeta por rol (monograma, nombre, descripción corta, Agregar/Incluido y "Ver reglas"). */
const roleGroups=()=>{const sp=specials();return [
  {id:'aldea',t:T('Aldea'),ks:sp.filter(k=>R[k].team==='aldea'&&!R[k].lobbyGroup)},
  {id:'lobos',t:T('Lobos'),ks:sp.filter(k=>R[k].team==='lobos')},
  {id:'solo',t:T('Bando propio o variable'),ks:sp.filter(k=>R[k].team==='solo'||R[k].team==='neutral'||R[k].lobbyGroup==='variable')}]};
const openGroups={aldea:true};
function roleCard(k){
  const r=RT(k),c=CFG.roles[k]||0,mx=maxCopies(k);
  return `<div class="rc${c?' on':''}" data-r="${k}">${emb(k)}<div class="rb"><b>${esc(r.n)}</b><p>${esc(r.desc)}</p>
    <div class="rf">${mx>1?`<span class="step sm"><button data-dec="${k}" aria-label="${T('Quitar una copia de {n}',{n:esc(r.n)})}">−</button><b>${c}</b><button data-inc="${k}" aria-label="${T('Sumar una copia de {n}',{n:esc(r.n)})}">+</button></span>`
      :`<button class="tog" aria-pressed="${c?'true':'false'}" aria-label="${esc(r.n)}: ${T(c?'incluido':'agregar')}">${T(c?'Incluido':'Agregar')}</button>`}
    <button class="more" data-info="${k}">${T('Ver reglas')}</button></div></div></div>`;
}
function rolesPicker(){
  return `<div class="card" id="rp"><div class="rphead"><h2>${T('Roles')}</h2><p class="sub" id="rsum"></p></div><div class="bal" id="bal"></div>
  ${roleGroups().map(g=>`<details class="rsec" data-rg="${g.id}"${openGroups[g.id]?' open':''}><summary><span>${g.t}</span><span class="cnt" data-gc="${g.id}"></span></summary>
    ${g.id==='lobos'?`<div class="rbase">${emb('lobo')}<div class="rb"><b>${T('Lobos comunes')}</b><p>${esc(RT('lobo').desc)} <button class="more" data-info="lobo">${T('Ver reglas')}</button></p></div><span class="step"><button id="wm" aria-label="${T('Un lobo menos')}">−</button><b id="wv">${CFG.wolves}</b><button id="wp" aria-label="${T('Un lobo más')}">+</button></span></div>`:''}
    <div class="rgrid">${g.ks.map(roleCard).join('')}</div></details>`).join('')}
  <p class="sub">${T('Los lugares que sobran se completan con')} <button class="more" data-info="aldeano">${T('Aldeanos')}</button>.</p></div>`;
}
/* Actualiza tarjetas, contadores y el resumen del mazo sin redibujar el lobby. */
function refreshRoles(){
  const rp=document.getElementById('rp');if(!rp)return;
  rp.querySelectorAll('.rc').forEach(el=>{
    const k=el.dataset.r,n=CFG.roles[k]||0;el.classList.toggle('on',n>0);
    const t=el.querySelector('.tog');if(t){t.textContent=T(n?'Incluido':'Agregar');t.setAttribute('aria-pressed',n?'true':'false');t.setAttribute('aria-label',`${rn(k)}: ${T(n?'incluido':'agregar')}`)}
    const sb=el.querySelector('.step b');if(sb)sb.textContent=n;
  });
  roleGroups().forEach(g=>{const n=g.ks.reduce((s,k)=>s+(CFG.roles[k]||0),0)+(g.id==='lobos'?CFG.wolves:0),el=rp.querySelector(`[data-gc="${g.id}"]`);if(el)el.textContent=n?T(n>1?'{n} elegidos':'{n} elegido',{n}):''});
  const wv=document.getElementById('wv');if(wv)wv.textContent=CFG.wolves;
  const n=ls().length,sp=spList(),lw=CFG.wolves+sp.filter(k=>R[k].team==='lobos').length,ald=Math.max(0,n-CFG.wolves-sp.length),err=setupText(setupIssue(n,CFG.wolves,sp)),s=document.getElementById('rsum');
  if(s)s.innerHTML=`${rolesSummary(n,lw,sp.length,ald)}${err?` <span class="err">${esc(err)}</span>`:''}`;
  /* Equilibrio: suma de pesos de las cartas (engine.js). Si todavía no hay jugadores suficientes, se calcula para el mínimo del mazo. */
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
/* Textos del indicador de equilibrio (balanceLevel en engine.js). */
const BALTX={lobos2:'Mucha ventaja para los lobos',lobos1:'Leve ventaja para los lobos',par:'Bastante parejo',aldea1:'Leve ventaja para la aldea',aldea2:'Mucha ventaja para la aldea'};

/* ---------- Mazos guardados ----------
   La mesa guarda mazos (cantidad de lobos y roles especiales) en este dispositivo, para cargarlos con un toque.
   Se crean, renombran, actualizan y borran desde la sala de espera. Las reglas de la partida no son parte del mazo. */
const PKEY='aw-mazos';
let PRESETS=(()=>{try{const o=JSON.parse(localStorage.getItem(PKEY)||'null');if(Array.isArray(o))return o.filter(x=>x&&typeof x.name==='string'&&x.name.trim()).map(x=>({id:String(x.id||Math.random().toString(36).slice(2)),name:x.name.trim().slice(0,30),wolves:okInt(x.wolves,1,20)?x.wolves:1,roles:cleanRoles(x.roles)}))}catch(e){}return null})();
/* Mazo cargado por última vez (para ofrecer guardar los cambios). */
let curPreset=null;
const savePresets=()=>{try{localStorage.setItem(PKEY,JSON.stringify(PRESETS))}catch(e){}};
/* Mazos de ejemplo, la primera vez: se pueden editar o borrar como cualquier otro. */
const seedPresets=()=>[
  {id:'p1',name:T('Clásico'),wolves:2,roles:{vidente:1,doctor:1}},
  {id:'p2',name:T('Intermedio'),wolves:2,roles:{esbirro:1,vidente:1,doctor:1,cazador:1,bruja:1,cupido:1}},
  {id:'p3',name:T('Caos'),wolves:2,roles:{esbirro:1,asesino:1,curtidor:1,perro:1,doble:1,vidente:1,doctor:1,bruja:1,cazador:1,guardaespaldas:1,aprendiz:1}}];
const deckKey=(w,r)=>w+'|'+Object.keys(r||{}).filter(k=>r[k]>0).sort().map(k=>k+':'+r[k]).join(',');
const presetSummary=p=>[T(p.wolves===1?'1 lobo':'{n} lobos',{n:p.wolves}),Object.entries(p.roles).map(([k,c])=>rn(k)+(c>1?` ×${c}`:'')).join(', '),T('desde {n} jugadores',{n:minPlayers(p.wolves,spOf(p.roles))})].filter(Boolean).join(' · ');
function shareDeck(w,r,name,btn){
  const url=deckURL(w,r,name),prev=btn?btn.textContent:'';
  const ok=()=>{if(!btn)return;btn.textContent=T('¡Enlace copiado!');clearTimeout(btn._t);btn._t=setTimeout(()=>{if(btn.isConnected)btn.textContent=prev},2000)};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(ok,()=>prompt(T('Copiá este enlace para compartir el mazo:'),url));
  else prompt(T('Copiá este enlace para compartir el mazo:'),url);
}
function presetsCard(){
  if(!PRESETS){PRESETS=seedPresets();savePresets()}
  const now=deckKey(CFG.wolves,CFG.roles),cur=PRESETS.find(p=>p.id===curPreset),mod=cur&&deckKey(cur.wolves,cur.roles)!==now;
  const rows=PRESETS.map(p=>{const used=deckKey(p.wolves,p.roles)===now;return `<div class="mzr${used?' on':''}"><div class="rb"><b>${esc(p.name)}</b><p>${esc(presetSummary(p))}</p></div><div class="mzb"><button class="tog" data-mu="${p.id}" aria-pressed="${used}">${T(used?'En uso':'Usar')}</button><div><button class="more" data-me="${p.id}" aria-label="${T('Editar {n}',{n:esc(p.name)})}">${T('Editar')}</button> · <button class="more" data-msh="${p.id}" aria-label="${T('Compartir {n}',{n:esc(p.name)})}">${T('Compartir')}</button></div></div></div>`}).join('')||`<p class="sub">${T('Todavía no hay mazos guardados.')}</p>`;
  return `<h2>${T('Mazos guardados')}</h2><p class="sub">${T('Cargá un mazo con un toque: cambia los lobos y los roles, no las reglas. Se guardan en este dispositivo.')}</p><div class="mzl">${rows}</div>
    ${mod?`<p class="sub mzm">${T('Cambiaste los roles de «{n}».',{n:esc(cur.name)})}</p><div class="mzact"><button class="btn" data-ms="upd">${T('Guardar los cambios')}</button><button class="btn alt" data-ms="new">${T('Guardar como mazo nuevo')}</button></div>`
      :`<button class="btn alt" data-ms="new">${T('Guardar los roles elegidos como mazo')}</button>`}
    <button class="btn alt" data-msh="cur">${T('Copiar enlace del mazo actual')}</button>`;
}
function refreshPresets(){const el=document.getElementById('mz');if(!el)return;const h=presetsCard();if(el._h!==h){el._h=h;el.innerHTML=h}}
function bindPresets(){
  const el=document.getElementById('mz');if(!el)return;
  el.addEventListener('click',ev=>{
    const u=ev.target.closest('[data-mu]'),e=ev.target.closest('[data-me]'),s=ev.target.closest('[data-ms]'),sh=ev.target.closest('[data-msh]');
    if(u){const p=PRESETS.find(x=>x.id===u.dataset.mu);if(!p)return;CFG.wolves=p.wolves;CFG.roles={...p.roles};curPreset=p.id;refreshRoles()}
    else if(e)presetSheet(e.dataset.me);
    else if(sh){
      if(sh.dataset.msh==='cur'){const cur=PRESETS.find(x=>x.id===curPreset&&deckKey(x.wolves,x.roles)===deckKey(CFG.wolves,CFG.roles));shareDeck(CFG.wolves,CFG.roles,cur?cur.name:'',sh)}
      else{const p=PRESETS.find(x=>x.id===sh.dataset.msh);if(p)shareDeck(p.wolves,p.roles,p.name,sh)}
    }
    else if(s){if(s.dataset.ms==='upd'){const p=PRESETS.find(x=>x.id===curPreset);if(p){p.wolves=CFG.wolves;p.roles={...cleanRoles(CFG.roles)};savePresets();refreshPresets()}}else presetSheet(null)}
  });
  refreshPresets();
}
/* Hoja para guardar un mazo nuevo (id null) o editar uno: nombre, reemplazar sus roles por los elegidos ahora, o borrarlo. */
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
const stepper=(id,label,val,hint='')=>`<div class="set"><span class="ot"><b>${label}</b>${hint?`<small>${hint}</small>`:''}</span><span class="step"><button id="${id}m" aria-label="${T('Menos')}">−</button><b id="${id}v">${val}</b><button id="${id}p" aria-label="${T('Más')}">+</button></span></div>`;
/* Opción con interruptor: el <input> conserva su id, así que los onchange no cambian. */
const opt=(id,on,t,d='')=>`<label class="opt"><span class="ot"><b>${t}</b>${d?`<small>${d}</small>`:''}</span><input type="checkbox" id="${id}" ${on?'checked':''}><i class="sw" aria-hidden="true"></i></label>`;
function drawHost(){
  const p=S.phase;
  if(p==='lobby'){
    if(!document.getElementById('pl')){
      $.innerHTML=`<div class="cols lt"><div>
      <div class="card joincard"><p class="eyebrow">${T('Código de la sala')}</p>${tiles(code)}<div class="qr" id="qr" role="img" aria-label="${T('Código QR para entrar a la sala')}"></div><p class="sub">${T('Cada jugador escanea el QR con la cámara del celular, o entra con este código.')}</p></div>
      <div class="card"><div class="ch"><h2>${T('Jugadores')}</h2><span class="badge" id="cnt"></span></div><div class="chips" id="pl"></div></div>
      <div class="card"><h2>${T('Vista para el proyector')}</h2><p class="sub">${T('Solo muestra la partida, sin controles ni roles secretos. Abrila en la computadora conectada al proyector.')}</p><a class="btn alt" href="${esc(viewURL())}" target="_blank" rel="noopener">${T('Abrir la vista para el proyector')}</a></div>
      ${SIM?`<div class="card sim"><div class="ch"><h2>${T('Simulación')}</h2><span class="tag">${T('prueba')}</span></div><p class="sub">${T('Los bots juegan solos y eligen al azar. Podés mezclarlos con jugadores reales.')}</p>
        <div class="grid"><button id="b1">${T('Agregar 1 bot')}</button><button id="b5">${T('Agregar 5 bots')}</button></div>
        <div style="margin-top:12px">${opt('fa',FAST,T('Narración rápida'),T('Sin voz y con pausas mínimas.'))}${opt('au',AUTO,T('Autojuego'),T('Los bots votan y la mesa pasa a la noche sola.'))}</div></div>`:''}
      <div class="card"><h2>${T('Narrador')}</h2><label class="fl">${T('Idioma')}</label>${langSw('l')}<p class="sub" style="font-size:13px">${T('La mesa narra en el idioma elegido en este dispositivo. Cada jugador puede elegir el suyo en su celular.')}</p>
        ${bilSw()}
        <label class="fl" for="vs">${T('Voz')}</label><select id="vs"></select><p class="sub" id="vh" style="font-size:13px"></p>
        ${stepper('vr',T('Velocidad de la voz'),rateLabel(),T('Más lenta ayuda a quienes están aprendiendo el idioma.'))}
        <button class="btn alt" id="vt" style="margin-top:8px">${ic('vol')}${T('Probar voz')}</button></div>
      <div class="card"><h2>${T('Sonido')}</h2>
        <div class="volr"><div class="volh"><span>${T('Música ambiental')}</span><b id="vbv">${Math.round(AMB.getBedVol()*100)}%</b></div><input type="range" class="rng" id="vb" min="0" max="100" step="5" value="${Math.round(AMB.getBedVol()*100)}" aria-label="${T('Música ambiental')}"></div>
        <div class="volr"><div class="volh"><span>${T('Efectos de sonido')}</span><b id="vfv">${Math.round(AMB.getFxVol()*100)}%</b></div><input type="range" class="rng" id="vf" min="0" max="100" step="5" value="${Math.round(AMB.getFxVol()*100)}" aria-label="${T('Efectos de sonido')}"></div>
        <p class="ast" id="ast"><i></i><span></span></p>
        <button class="btn alt" id="fxT" style="margin-top:10px">${ic('vol')}${T('Probar efecto')}</button></div>
      </div><div>
      <div class="card"><h2>${T('Reglas de la partida')}</h2><div style="margin-top:6px">
        ${opt('dr',CFG.docNoRepeat,T('El Doctor no repite objetivo'),T('No puede proteger a la misma persona dos noches seguidas.'))}
        ${opt('rv',CFG.reveal,T('Revelar el rol de cada eliminado'),T('Al morir, todos ven qué carta tenía.'))}
        ${opt('ov2',CFG.openVote,T('Votación a la vista'),T('Se ve en vivo quién vota a favor y quién en contra.'))}
        ${stepper('u',T('Tiempo por turno nocturno'),CFG.turn?T('{n} s',{n:CFG.turn}):T('Sin límite'),T('Si alguien no actúa a tiempo, su turno se omite.'))}
        ${stepper('vt2',T('Tiempo para votar'),CFG.vtime?T('{n} s',{n:CFG.vtime}):T('Sin límite'),T('Si se acaba el tiempo, la votación se cierra con los votos actuales.'))}
        ${opt('tm',CFG.timer,T('Temporizador de debate'),T('Avisa cuando se acaba el tiempo; no corta el debate.'))}
        ${stepper('tm',T('Minutos por día'),CFG.tmin)}
      </div></div>
      <div class="card" id="mz"></div>
      ${rolesPicker()}
      </div></div>
      <div class="startbar"><div class="in"><div class="err" id="er"></div><button class="btn" id="go">${T('Iniciar partida')}</button></div></div>`;
      bindPresets();bindRoles();
      showQR();
      document.getElementById('dr').onchange=ev=>{CFG.docNoRepeat=ev.target.checked;saveCfg()};
      document.getElementById('rv').onchange=ev=>{CFG.reveal=ev.target.checked;saveCfg()};
      document.getElementById('ov2').onchange=ev=>{CFG.openVote=ev.target.checked;saveCfg()};
      document.getElementById('tm').onchange=ev=>{CFG.timer=ev.target.checked;saveCfg()};
      const setW=v=>{CFG.wolves=Math.min(20,Math.max(1,v));refreshRoles()};
      on('wm',()=>setW(CFG.wolves-1));on('wp',()=>setW(CFG.wolves+1));
      const setU=v=>{CFG.turn=Math.min(180,Math.max(0,v));saveCfg();document.getElementById('uv').textContent=CFG.turn?T('{n} s',{n:CFG.turn}):T('Sin límite')};
      on('um',()=>setU(CFG.turn-15));on('up',()=>setU(CFG.turn+15));
      const setVt=v=>{CFG.vtime=Math.min(180,Math.max(0,v));saveCfg();document.getElementById('vt2v').textContent=CFG.vtime?T('{n} s',{n:CFG.vtime}):T('Sin límite')};
      on('vt2m',()=>setVt(CFG.vtime-15));on('vt2p',()=>setVt(CFG.vtime+15));
      const setT=v=>{CFG.tmin=Math.min(15,Math.max(1,v));saveCfg();document.getElementById('tmv').textContent=T('{n} min',{n:CFG.tmin})};
      document.getElementById('tmv').textContent=T('{n} min',{n:CFG.tmin});
      on('tmm',()=>setT(CFG.tmin-1));on('tmp',()=>setT(CFG.tmin+1));
      if(SIM){
        on('b1',()=>addBots(1));on('b5',()=>addBots(5));
        document.getElementById('fa').onchange=ev=>{FAST=ev.target.checked;setFastSpeech(FAST)};
        document.getElementById('au').onchange=ev=>AUTO=ev.target.checked;
      }
      refreshVoiceUI();
      document.getElementById('vs').onchange=ev=>setVoicePref(ev.target.value);
      on('vt',()=>{AMB.init();say(pick(lines().night),true)});
      const setR=d=>{document.getElementById('vrv').textContent=stepRate(d)};
      on('vrm',()=>setR(-1));on('vrp',()=>setR(1));
      const refreshAudioUI=()=>{
        const el=document.getElementById('ast');if(!el)return;
        const st=AMB.status(),sp=el.querySelector('span');
        el.className='ast'+(st.started&&st.done===st.total?(st.ok===st.total?' ok':' warn'):'');
        sp.textContent=!st.started?T('Los sonidos se cargan al abrir o probar el audio.'):st.done<st.total?T('Cargando sonidos ({a}/{b})…',{a:st.ok,b:st.total}):st.ok===st.total?T('Sonidos listos ({a}/{b})',{a:st.ok,b:st.total}):T('Algunos sonidos no cargaron ({a}/{b})',{a:st.ok,b:st.total});
      };
      AMB.onStatus(refreshAudioUI);refreshAudioUI();
      document.getElementById('vb').oninput=ev=>{const v=+ev.target.value;document.getElementById('vbv').textContent=v+'%';AMB.setBedVol(v/100)};
      document.getElementById('vf').oninput=ev=>{const v=+ev.target.value;document.getElementById('vfv').textContent=v+'%';AMB.setFxVol(v/100)};
      on('fxT',()=>{AMB.init();AMB.fx('aullido');refreshAudioUI()});
      on('go',e=>{
        const err=setupText(setupIssue(ls().length,CFG.wolves,spList()));
        if(err)return document.getElementById('er').textContent=err;
        e.currentTarget.disabled=true;unlockAudio();keepAwake();
        startGame();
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
    $.innerHTML=`${phase('cards',T('Repartiendo roles'),`<p class="sub">${T('Cada jugador mira su carta en su celular y confirma.')}</p>`,{br:1})}${readyCard()}${deckMini()}${simView()}`;return;
  }
  if(p==='night'){
    const off=alive().filter(x=>x.online===false).map(x=>x.name);
    $.innerHTML=`${phase('moon',T('Noche {n}',{n:S.n||''}),msgP(S.msg),{br:1})}${turnBar()}${off.length?`<div class="card"><div class="ch"><h2>${ic('wifi')} ${T('Sin conexión')}</h2></div><p class="sub">${esc(off.join(', '))}. ${T(CFGR.turn?'Si no vuelven, su turno se omite al terminar el tiempo.':'Si no vuelven, la partida espera.')}</p></div>`:''}${S.step||S.hunt?`<div class="center" style="gap:10px;flex-wrap:wrap"><button class="btn alt" id="pz" style="width:auto;min-width:170px">${ic(paused?'play':'pause')}${T(paused?'Reanudar':'Pausar')}</button><button class="btn alt" id="sk" style="width:auto;min-width:190px">${T('Saltar este turno')}</button></div>`:''}${simView()}`;
    on('pz',togglePause);on('sk',()=>{skip=true;ping()});return;
  }
  if(p==='day'){
    const A=alive(),V=A.filter(x=>!x.novote),nv=VOTE?Object.keys(VOTE.votes||{}).length:0;
    const off=V.filter(x=>x.online===false).length;
    const hasTmr=S.until||S.rem!=null,hasVtmr=VOTE&&VOTE.status==='voting'&&(S.vuntil||S.vrem!=null);
    $.innerHTML=`${phase('sun',T('Día {n}',{n:S.n||''}),msgP(S.msg))}
    ${S.paused?pauseBanner():''}
    <div class="cols"><div>
    ${hasTmr?`<div class="card tmr"><span><p class="eyebrow" style="margin:0">${T('Tiempo de debate')}${S.paused?` · <span class="tag">${T('En pausa')}</span>`:''}</p></span><b id="tmr"></b></div>${timeUp()}`:''}
    ${VOTE?`<div class="card"><div class="ch"><p class="eyebrow" style="margin:0">${T(VOTE.status==='second'?'Pedido de votación':'Votación en curso')}</p>${hasVtmr?`<span class="badge" id="vtmr"></span>`:''}</div><h2>${T('Votación contra {n}',{n:nm(VOTE.target)})}</h2>${msgP(vSay(),' sm')}${VOTE.status==='second'?'':`<p class="sub">${T('Votos: {a} de {b}.',{a:nv,b:V.length})}${off?' '+T('Sin conexión: {n} (no se los espera).',{n:off}):''}</p>`}${VOTE.status==='voting'?`<div class="bar"><i style="width:${100*nv/Math.max(1,V.length)}%"></i></div>${liveVotes()}<button class="btn alt" id="cl">${T('Cerrar votación con los votos actuales')}</button>`:`<button class="btn alt" id="cx">${T('Cancelar votación')}</button>`}</div>`:''}
    ${voteBars()}
    ${S.hunt?`${turnBar()}<button class="btn alt" id="sk">${T('Saltar disparo')}</button>`:''}
    <div class="mzact"><button class="btn" id="zz" ${VOTE||S.hunt||S.paused?'disabled':''}>${ic('moon')}${T('Ir a dormir')}</button><button class="btn alt" id="pz">${ic(paused?'play':'pause')}${T(paused?'Reanudar':'Pausar')}</button></div>
    </div><div>
    <div class="card"><div class="ch"><h2>${T('Siguen en pie')}</h2><span class="badge">${A.length}</span></div><div class="chips">${A.map(x=>x.online===false&&!S.hunt?`<span class="chip off">${av(x.name)}${esc(shownName(x))}<button class="x" data-drop="${x.id}" aria-label="${T('Retirar a {n} por abandono',{n:esc(x.name)})}">${ic('x')}</button></span>`:chip(shownName(x),x.online===false?'off':'')).join('')}</div></div>
    ${fallen()}
    ${pubView()}
    ${S.sus?`<div class="card"><h2>${T('Sospechas de la noche')}</h2><p class="sub">${T('Lo que marcó el pueblo con los ojos cerrados: {s}',{s:esc(S.sus)})}</p></div>`:''}
    ${deckMini()}${simView()}
    </div></div>`;
    on('pz',togglePause);on('sk',()=>{skip=true;ping()});on('zz',()=>{goSleep=true;ping()});
    on('cl',()=>{if(confirm(T('¿Cerrar la votación? Quien no votó cuenta como no a favor.'))){closeV=true;ping()}});
    on('cx',()=>{put('vote',null);put('ballots',null)});
    $.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.drop,x=PL[id];if(!x||!x.alive||S.hunt)return;
      if(confirm(T(G('¿Retirar a {n} de la partida por abandono? Quedará eliminado.','¿Retirar a {n} de la partida por abandono? Quedará eliminada.',x.g||''),{n:x.name}))){dropReq=id;ping()}
    });
    tickTimer();
    return;
  }
  if(p==='end'){
    $.innerHTML=`${phase('trophy',winText(S.winner),endMsg(),{cls:'win'})}<div class="cols"><div>${rolesTable()}<button class="btn" id="rm">${T('Revancha')} <small>${T('(mismos jugadores)')}</small></button>${dlBtn()}</div><div>${chronView()}</div></div>`;
    on('rm',e=>{e.currentTarget.disabled=true;rematch()});on('dl',downloadChron);
  }
}

/* ---------- Resumen descargable (summary.js) ---------- */
const downloadChron=()=>dlSummary({code,players:ls(),reveal:REV,winner:S.winner,chron:CHRON});
const dlBtn=()=>`<button class="btn alt" id="dl">${ic('download')}${T('Descargar resumen')}</button>`;

/* ---------- Vista para el proyector ----------
   Lo mismo que la pantalla de la mesa, sin botones ni configuración y sin nada secreto: sirve para que toda el aula siga la partida. */
function drawView(){
  const p=S.phase,A=alive();
  if(p==='lobby'){
    const L=ls();
    $.innerHTML=`<div class="cols lt"><div><div class="card joincard"><p class="eyebrow">${T('Código de la sala')}</p>${tiles(code)}<div class="qr" id="qr" role="img" aria-label="${T('Código QR para entrar a la sala')}"></div><p class="sub">${T('Entren con el QR o con este código.')}</p></div></div>
      <div><div class="card"><div class="ch"><h2>${T('Jugadores')}</h2><span class="badge">${L.length}</span></div><div class="chips">${L.map(x=>chip(x.name)).join('')||`<span class="sub">${T('Todavía no entró nadie. Compartí el código.')}</span>`}</div></div>
      <div class="card"><h2>${T('Idioma')}</h2>${langSw('l')}<div class="center">${bilSw()}</div></div></div></div>`;
    showQR();return;
  }
  if(p==='roles'){
    $.innerHTML=`${phase('cards',T('Repartiendo roles'),`<p class="sub">${T('Cada jugador mira su carta en su celular y confirma.')}</p>`,{br:1})}${readyCard()}${deckMini()}`;return;
  }
  if(p==='night'){$.innerHTML=`${phase('moon',T('Noche {n}',{n:S.n||''}),msgP(S.msg),{br:1})}${turnBar()}`;return}
  if(p==='day'){
    const V=A.filter(x=>!x.novote),nv=VOTE?Object.keys(VOTE.votes||{}).length:0;
    const hasTmr=S.until||S.rem!=null,hasVtmr=VOTE&&VOTE.status==='voting'&&(S.vuntil||S.vrem!=null);
    $.innerHTML=`${phase('sun',T('Día {n}',{n:S.n||''}),msgP(S.msg))}
    ${S.paused?pauseBanner():''}
    <div class="cols"><div>
    ${hasTmr?`<div class="card tmr"><span><p class="eyebrow" style="margin:0">${T('Tiempo de debate')}${S.paused?` · <span class="tag">${T('En pausa')}</span>`:''}</p></span><b id="tmr"></b></div>${timeUp()}`:''}
    ${VOTE?`<div class="card"><div class="ch"><p class="eyebrow" style="margin:0">${T(VOTE.status==='second'?'Pedido de votación':'Votación en curso')}</p>${hasVtmr?`<span class="badge" id="vtmr"></span>`:''}</div><h2>${T('Votación contra {n}',{n:nm(VOTE.target)})}</h2>${msgP(vSay(),' sm')}${VOTE.status==='voting'&&CFGR.openVote?`<p class="sub">${T('Votos: {a} de {b}.',{a:nv,b:V.length})}</p><div class="bar"><i style="width:${100*nv/Math.max(1,V.length)}%"></i></div>${liveVotes()}`:''}</div>`:''}
    ${voteBars()}${S.hunt?turnBar():''}
    </div><div>
    <div class="card"><div class="ch"><h2>${T('Siguen en pie')}</h2><span class="badge">${A.length}</span></div><div class="chips">${A.map(x=>chip(shownName(x))).join('')}</div></div>
    ${fallen()}
    ${pubView()}
    ${S.sus?`<div class="card"><h2>${T('Sospechas de la noche')}</h2><p class="sub">${T('Lo que marcó el pueblo con los ojos cerrados: {s}',{s:esc(S.sus)})}</p></div>`:''}
    ${deckMini()}
    </div></div>`;
    tickTimer();return;
  }
  if(p==='end'){$.innerHTML=`${phase('trophy',winText(S.winner),endMsg(),{cls:'win'})}<div class="cols"><div>${rolesTable()}${dlBtn()}</div><div>${chronView()}</div></div>`;on('dl',downloadChron);return}
}

/* ---------- Pantalla del jugador ---------- */
function drawPlayer(){
  const p=P(me);
  if(!p){if(plLoaded&&S.phase==='lobby')leave(T('La mesa te sacó de la sala.'),true);return}
  const A=alive(),ph=S.phase,rl=RT(p.role)||{n:'',desc:''};
  const deckBtn=CFGR.deck?`<div class="center"><button class="linkb" id="dk">${ic('cards')}${T(showDeck?'Ocultar roles en juego':'Ver roles en juego')}</button></div>${showDeck?deckView():''}`:'';
  const show=h=>{$.innerHTML=h;on('nt',()=>set(ref(db,`rooms/${code}/secret/${me}/note`),null));on('oc',()=>openCard(true));on('cc',()=>openCard(false));on('dk',()=>{showDeck=!showDeck;draw()});bindInfo()};
  /* Vínculos (amantes y los que se sumen): cada tipo se describe en LINKS de engine.js. */
  /* Un vínculo recién creado no se muestra hasta el amanecer: así nadie tiene que abrir los ojos de noche. */
  const fresh=t=>S.phase==='night'&&(p.linksAt||{})[t]===S.n;
  const linkCard=()=>Object.entries(p.links||{}).filter(([t,o])=>LINKS[t]&&PL[o]&&!fresh(t)).map(([t,o])=>{const L=LINKS[t],r=(p.linkRoles||{})[t];return `<div class="note">${t==='love'?T(G('Cupido te flechó: estás enamorado de <b>{n}</b>.','Cupido te flechó: estás enamorada de <b>{n}</b>.'),{n:nm(o)}):T('Tu {l} es <b>{n}</b>.',{l:esc(linkName(t)),n:nm(o)})}${L.showRole&&R[r]?' '+T('Su rol: <b>{r}</b>.',{r:esc(rn(r,PL[o]?.g))}):''}</div>`}).join('');
  const lovCard=linkCard();
  const kin=(p.kin||[]).map(id=>PL[id]?.name).filter(Boolean);
  const wolvesKnown=(p.wolves||[]).map(id=>PL[id]?.name).filter(Boolean);
  const mates=rl.pack?(p.mates||[]).map(id=>PL[id]?.name).filter(Boolean):[];
  /* La carta es lo único que muestra datos del rol: se abre a pedido y se oculta sola. */
  const backIn=`<b class="mk">AW</b><span>${T('Mi carta')}</span><small>${T('Tocala para verla. Se oculta sola.')}</small>`;
  const backFace=b=>b?`<button class="cardbtn" id="oc">${backIn}</button>`:`<div class="cardbtn face fr">${backIn}</div>`;
  const facts=[mates.length?`<p>${T('Tus compañeros: <b>{n}</b>',{n:esc(mates.join(', '))})}</p>`:'',kin.length?`<p>${T('Comparten tu rol: <b>{n}</b>',{n:esc(kin.join(', '))})}</p>`:'',wolvesKnown.length?`<p>${T('Los lobos son: <b>{n}</b>',{n:esc(wolvesKnown.join(', '))})}</p>`:'',rl.night&&rl.night.effect==='witch'?`<p>${T('Poción de vida: <b>{a}</b> · Poción de muerte: <b>{b}</b>',{a:T((p.spent||{}).heal?'usada':'disponible'),b:T((p.spent||{}).kill?'usada':'disponible')})}</p>`:''].join('');
  const panel=x=>`<div class="role">${emb(p.role,'lg')}<p class="eyebrow" style="margin:0 0 4px">${T('Tu rol')}</p><h2>${esc(rn(p.role,myG()))}</h2><p>${esc(rl.desc)}</p><button class="more" data-info="${p.role}">${T('Ver reglas completas')}</button>${facts?`<div class="info">${facts}</div>`:''}${p.note?`<div class="note">${esc(M(p.note))}${trS(p.note)}</div><button class="btn alt" id="nt">${T('Entendido')}</button>`:''}${lovCard}${x||''}<button class="btn" id="cc">${T('Ocultar carta')}</button></div>`;
  /* Abierta: dorso y rol apilados, girados para mostrar el rol. Cerrándose: el mismo par gira de vuelta. Cerrada: solo el dorso. */
  const cardView=x=>{
    const anim=Date.now()-cardAt<700,both=`<div class="inner">${backFace(false)}<div class="face bk">${panel(x)}</div></div>`;
    return card?`<div class="flip open${anim?' go':''}">${both}</div>`:anim&&cardAt?`<div class="flip back">${both}</div>`:backFace(true);
  };
  if(ph==='lobby'){const L=ls();show(`${phase('users',T('Hola, {n}',{n:esc(p.name)}),`<p class="sub">${T('Ya estás en la sala. La partida empieza cuando la mesa la inicie.')}</p>`,{br:1})}<div class="card"><div class="ch"><h2>${T('En la sala')}</h2><span class="badge">${L.length}</span></div><div class="chips">${L.map(x=>chip(x.name)).join('')}</div></div><div class="center"><button class="linkb" id="rn">${T('Cambiar mi nombre')}</button></div><div class="card"><h2>${T('Idioma')}</h2>${langSw('l')}<div class="center">${bilSw()}</div></div><div class="card"><h2>${T('Cómo te nombra el narrador')}</h2>${genSw(false)}</div>`);on('rn',renameSheet);return}
  if(ph==='end'){show(`${phase('trophy',winText(S.winner),endMsg(),{cls:'win'})}${rolesTable()}${chronView()}${dlBtn()}`);on('dl',downloadChron);return}
  if(ph==='roles'){
    show(`${phase('cards',T('Tu carta'),`<p class="sub">${T('Mirala sin que nadie vea tu pantalla.')}</p>`)}${cardView()}${p.ready?`<p class="sub c" style="margin-top:16px">${T('Listo. Esperando a los demás…')}</p>`:`<button class="btn" id="ok">${T('Ya vi mi rol')}</button>`}${deckBtn}`);
    on('ok',()=>{card=false;set(ref(db,`rooms/${code}/players/${me}/ready`),true)});return;
  }
  if(!p.alive){
    if(p.shoot&&!p.shootT){
      show(`${phase('target',T(G('Fuiste eliminado','Fuiste eliminada')),`<p class="sub">${T('Elegí a quién llevarte con vos.')}</p>`)}${turnBar()}<div class="grid">${A.map(x=>`<button data-s="${x.id}">${av(x.name)}<span class="nmx">${esc(x.name)}</span></button>`).join('')}</div>`);
      $.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>set(ref(db,`rooms/${code}/players/${me}/shootT`),b.dataset.s));return;
    }
    show(`${phase('eyeoff',T(G('Estás eliminado','Estás eliminada')),`<p class="sub">${T('Seguí la partida en silencio, sin dar pistas.')}</p>`)}${deckBtn}`);return;
  }
  if(ph==='night'){
    /* Mientras se llama a un turno, TODOS los vivos ven una grilla con el mismo aspecto: quien tiene el rol actúa de verdad
       y el resto marca a quién sospecha. Así el gesto de tocar el celular no delata a nadie. */
    const step=!!S.step;
    /* Configuración con la que actúa en este turno (la propia, o la de la manada si se suma a ella). */
    const nc=step?stepCfg(p.role,S.step):null,ncx=step?stepTxt(p.role,S.step):null,grp=!!(nc&&nc.group),spent=p.spent||{};
    const mine=!!nc&&!(nc.once&&p.used)&&!exhausted(nc,spent),done=ACT[me]&&ACT[me].key===S.key;
    const fake=step&&!mine&&!(SUS[me]||{})[S.key];
    const grid=(sub,opts,extra='',hl=null)=>show(`${phase('moon',T('Es de noche'),`<p class="sub">${sub}</p>`)}${turnBar()}<div class="grid">${opts.map(x=>`<button data-t="${x.id}"${x.id===hl?' class="on"':''}>${av(x.name)}<span class="nmx">${esc(x.name)}</span></button>`).join('')}</div>${extra}`);
    if(mine&&(grp||!done)){
      let sub=esc(ncx.ask),opts=ncx.options?ncx.options.map(o=>({id:o.id,name:o.label})):nc.targets(me,A,ctxOf(p)),extra='';
      /* Bruja: ve a la víctima de los lobos y elige una poción (o ninguna). */
      if(nc.effect==='witch'){
        const v=p.victim;
        sub=(v&&PL[v]?T('Esta noche los lobos atacaron a <b>{n}</b>.',{n:nm(v)}):T('Esta noche los lobos no atacaron a nadie.'))+(spent.kill?'':T(' Tocá un nombre para usar la poción de muerte.'));
        if(spent.kill)opts=[];
        if(v&&PL[v]&&!spent.heal)extra+=`<button class="btn" id="hl">${T('Usar la poción de vida en {n}',{n:nm(v)})}</button>`;
        extra+=`<button class="btn alt" id="no">${T('No usar pociones')}</button>`;
      }
      if(p.last&&PL[p.last]&&!opts.some(x=>x.id===p.last)&&A.some(x=>x.id===p.last))sub+=T(' Esta noche no podés repetir a {n}.',{n:nm(p.last)});
      if(nc.pick===2){opts=opts.filter(x=>x.id!==sel[0]);if(sel.length)sub+=T(' Primero: <b>{n}</b>.',{n:nm(sel[0])})}
      /* La manada ve en vivo el voto de cada integrante y puede cambiar el suyo hasta coincidir. */
      if(grp&&(p.mates||[]).length){
        const pk=Object.entries(PACK).filter(([id,v])=>v&&v.key===S.key&&PL[id]);
        extra+=`<div class="card"><h2>${T('Votos de la manada')}</h2>${pk.length?pk.map(([id,v])=>`<div class="rowl"><span>${id===me?T('Vos'):nm(id)}</span><b>${nm(v.t)}</b></div>`).join(''):`<p class="sub">${T('Todavía nadie eligió.')}</p>`}<p class="sub">${T('Podés cambiar tu voto. Si a los 25 segundos de votar todos no coinciden, decide la mayoría.')}</p></div>`;
      }
      if(nc.optional)extra+=`<button class="btn" id="no">${T('No hacer nada')}</button>`;
      else if(!opts.length&&nc.effect!=='witch'){sub+=T(' No hay a quién elegir esta noche.');extra+=`<button class="btn" id="no">${T('Continuar')}</button>`}
      grid(sub,opts,extra,grp&&done?ACT[me].t:null);
      const act=v=>{set(ref(db,`rooms/${code}/act/${me}`),{key:S.key,t:v});if(grp&&rl.pack)set(ref(db,`rooms/${code}/pack/${me}`),{key:S.key,t:v}).catch(()=>{})};
      $.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{
        const t=b.dataset.t;
        if(nc.pick===2){if(!sel.length){sel=[t];draw()}else{const a=[sel[0],t];sel=[];act(a)}}
        else act(t);
      });
      on('no',()=>{sel=[];act('none')});
      on('hl',()=>act('heal'));
      return;
    }
    if(fake){
      grid(T('Tocá a quien sospechás. Nadie más lo ve.'),A.filter(x=>x.id!==me));
      $.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>set(ref(db,`rooms/${code}/sus/${me}/${S.key}`),b.dataset.t));
      return;
    }
    /* Disparo del Cazador al amanecer: las muertes ya se anunciaron, así que todos ven qué está pasando. */
    if(S.hunt){show(`${phase('target',T('Último disparo'),msgP(S.msg))}`);return}
    show(`${phase('moon',T('Es de noche'),`<p class="sub">${T(step?'Listo. Esperá a que el narrador indique cerrar los ojos.':'Mantené los ojos cerrados.')}</p>`,{br:1})}${p.info?`<div class="card"><p class="eyebrow">${T('Resultado')}</p>${esc(M(p.info))}${trS(p.info)}</div>`:''}`);
    return;
  }
  if(ph==='day'){
    const hasVtmr=VOTE&&VOTE.status==='voting'&&(S.vuntil||S.vrem!=null);
    let h=`${phase('sun',T('Día {n}',{n:S.n||''}),msgP(S.msg))}${S.paused?pauseBanner():''}`;
    if(!VOTE&&!picking&&!S.hunt&&!S.paused)h+=`<button class="btn" id="ov">${T('Abrir votación')}</button>`;
    if(!VOTE&&picking)h+=`<div class="card"><h2>${T('¿Contra quién abrís la votación?')}</h2><div class="grid">${A.filter(x=>x.id!==me).map(x=>`<button data-o="${x.id}">${av(x.name)}<span class="nmx">${esc(x.name)}</span></button>`).join('')}</div><button class="btn alt" id="cn">${T('Cancelar')}</button></div>`;
    if(VOTE){
      h+=`<div class="card"><div class="ch"><p class="eyebrow" style="margin:0">${T(VOTE.status==='second'?'Pedido de votación':'Votación en curso')}</p>${hasVtmr?`<span class="badge" id="vtmr"></span>`:''}</div><h2>${T('Votación contra {n}',{n:nm(VOTE.target)})}</h2>${msgP(vSay(),' sm')}`;
      if(VOTE.status==='second'){
        if(VOTE.opener===me)h+=`<p class="sub">${T('Esperando que alguien la secunde.')}</p><button class="btn alt" id="cv">${T('Cancelar votación')}</button>`;
        else if(VOTE.target!==me)h+=`<button class="btn" id="sc">${T('Secundar votación')}</button>`;
        else h+=`<p class="sub">${T('Están pidiendo votar contra vos.')}</p>`;
      }else{
        const v=(VOTE.votes||{})[me];
        h+=p.novote?`<p class="sub">${T('No podés votar: perdiste tu voto.')}</p>`:v===undefined?`<p style="margin:12px 0 0;font-weight:600">${T('¿Eliminar a esta persona?')}</p><div class="vote2"><button class="yes" data-v="1">${T('A favor')}</button><button data-v="0">${T('En contra')}</button></div>`:`<p class="sub">${T('Voto registrado. Esperando a los demás.')}</p>`;
        h+=liveVotes();
      }
      h+='</div>';
    }
    h+=voteBars()+`<div class="card"><div class="ch"><h2>${T('Siguen en pie')}</h2><span class="badge">${A.length}</span></div><div class="chips">${A.map(x=>chip(shownName(x))).join('')}</div></div>${fallen()}${pubView()}`;
    /* Acción de día del rol (por ahora, el agua bendita del Cura), definida en su ficha. */
    const dc=rl.day;let x='';
    if(dc){
      if(!(dc.once&&p.used)&&!DACT[me]&&!dayPick)x=`<button class="btn alt" id="hw">${esc(dc.label)}</button>`;
      if(dayPick)x=`<p class="sub">${esc(dc.ask)}</p><div class="grid">${dc.targets(me,A,ctxOf(p)).map(y=>`<button data-h="${y.id}">${av(y.name)}<span class="nmx">${esc(y.name)}</span></button>`).join('')}</div><button class="btn alt" id="hc">${T('Cancelar')}</button>`;
      if(DACT[me])x=`<p class="sub">${T('Listo. Esperá el resultado.')}</p>`;
    }
    h+=cardView(x)+deckBtn;
    show(h);
    on('ov',()=>{picking=true;draw()});on('cn',()=>{picking=false;draw()});
    on('hw',()=>{dayPick=true;draw()});on('hc',()=>{dayPick=false;draw()});
    $.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>{dayPick=false;set(ref(db,`rooms/${code}/dact/${me}`),b.dataset.h)});
    $.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{picking=false;
      voteTx(c=>c?undefined:{opener:me,target:b.dataset.o,status:'second',at:Date.now()})});
    on('cv',()=>set(ref(db,`rooms/${code}/vote`),null));
    on('sc',()=>voteTx(c=>c&&c.status==='second'&&c.opener!==me&&c.target!==me?{...c,status:'voting',second:me}:undefined));
    $.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>set(ref(db,`rooms/${code}/ballots/${me}`),{at:VOTE.at,v:+b.dataset.v}).catch(()=>{}));
    tickTimer();
  }
}

function draw(){
  const b=document.getElementById('lv');b.hidden=!code;document.getElementById('hdr').hidden=!code;
  b.innerHTML=`${ic('exit')}<span>${T(isHost?'Cerrar sala':'Salir')}</span>`;
  const lg=document.getElementById('lg');lg.hidden=!code;lg.textContent=LANG.toUpperCase();
  setGender(isHost?'':myG());
  if(!code||!S)return;
  const PHN={lobby:T('En espera'),roles:T('Reparto'),night:T('Noche {n}',{n:S.n||1}),day:T('Día {n}',{n:S.n||1}),end:T('Final')},me0=!isHost&&PL[me];
  document.getElementById('hm').innerHTML=`<span class="pill">${T('Sala {c}',{c:code})}</span><span class="pill ac">${PHN[S.phase]||''}</span>${me0?`<span class="pill nm">${esc(me0.name)}</span>`:''}`;
  /* Al cambiar de turno o de fase se descartan selecciones a medias; al volver al lobby o reparto se reinician los relojes de turno. */
  const k=S.phase+'|'+(S.n||0)+'|'+(S.key||'');
  if(k!==lastK){lastK=k;sel=[];picking=false;dayPick=false;if(S.phase==='lobby'||S.phase==='roles')stepSeen={}}
  document.body.dataset.ph=S.phase==='day'?'day':'night';clean();
  document.body.classList.toggle('host',isHost||VIEW);document.body.classList.toggle('view',VIEW);
  if(isHost){
    AMB.setMode(S.phase==='day'?'day':S.phase==='end'?'end':'night');
    const sb=document.getElementById('snd');sb.hidden=false;sb.innerHTML=ic(AMB.isOn()?'vol':'mute');sb.title=sb.ariaLabel=T('Sonido ambiente');
    sb.onclick=()=>{AMB.toggle();sb.innerHTML=ic(AMB.isOn()?'vol':'mute')};
    /* Repetir: vuelve a decir la última frase del narrador. Si está hablando, no lo interrumpe. */
    const rp=document.getElementById('rpt');rp.hidden=S.phase==='lobby';rp.innerHTML=ic('repeat');rp.title=rp.ariaLabel=T('Repetir lo último que dijo el narrador');
    rp.onclick=repeatLast;rptSync();
  }
  VIEW?drawView():isHost?drawHost():drawPlayer();
  syncAwake();
}

/* ---------- Modo simulación: bots ----------
   La mesa escribe en nombre de los bots (las reglas se lo permiten porque es la dueña de la sala).
   Cada acción se agenda una sola vez con una pequeña demora, para que parezca un jugador. */
const BOTN=['Ana','Beto','Caro','Dani','Eli','Fede','Gabi','Hugo','Inés','Juan','Kari','Leo','Mora','Nico','Oli','Pau'];
/* Trato de cada bot, para probar las tres formas (los nombres ambiguos quedan sin elegir). */
const BOTG={Ana:'f',Caro:'f',Inés:'f',Kari:'f',Mora:'f',Beto:'m',Fede:'m',Hugo:'m',Juan:'m',Leo:'m',Nico:'m'};
const BOTQ=new Set();
async function addBots(n){
  const used=new Set(ls().map(x=>x.name.toLowerCase())),u={};
  for(let i=0;i<n;i++){
    let name=BOTN.find(x=>!used.has(x.toLowerCase()))||'Bot '+(used.size+1);used.add(name.toLowerCase());
    u[`rooms/${code}/players/bot_${Math.random().toString(36).slice(2,8)}`]={name,alive:true,ready:false,bot:true,...(BOTG[name]?{g:BOTG[name]}:{})};
  }
  await update(ref(db),u);
}
function botChoice(b){
  const nc=stepCfg(b.role,S.step),A=alive();
  if(!nc)return 'none';
  if(nc.options)return pick(nc.options).id;
  /* Bruja: a veces salva a la víctima, a veces envenena a alguien, casi siempre guarda las pociones. */
  if(nc.effect==='witch'){
    const sp=b.spent||{},v=b.victim,x=Math.random();
    if(v&&!sp.heal&&x<.35)return 'heal';
    if(!sp.kill&&x>.8){const o=nc.targets(b.id,A,ctxOf(b));if(o.length)return pick(o).id}
    return 'none';
  }
  /* En la manada, si un compañero ya votó, lo sigue (así llegan a un acuerdo). */
  if(nc.group){const m=ls().find(x=>x.id!==b.id&&actsIn(x.role,S.step)&&ACT[x.id]?.key===S.key);if(m)return ACT[m.id].t}
  const opts=nc.targets(b.id,A,ctxOf(b));if(!opts.length)return 'none';
  if(nc.optional&&Math.random()<.4)return 'none';
  if(nc.pick===2){if(opts.length<2)return 'none';const s=shuffle([...opts]);return [s[0].id,s[1].id]}
  return pick(opts).id;
}
/* Las escrituras de los bots pueden ser rechazadas por las reglas si el turno ya cambió: se ignoran. */
const bput=(p,v)=>put(p,v).catch(()=>{});
function botTick(){
  if(!S||!code)return;
  const bots=ls().filter(p=>p.bot);if(!bots.length)return;
  const later=(k,f)=>{if(BOTQ.has(k))return;BOTQ.add(k);setTimeout(()=>{try{f()}catch(e){console.warn(e)}},FAST?150+Math.random()*450:800+Math.random()*2500)};
  const A=alive();
  if(S.phase==='roles')bots.filter(b=>!b.ready).forEach(b=>later('r'+b.id+(MEM.g||''),()=>bput(`players/${b.id}/ready`,true)));
  bots.filter(b=>!b.alive&&b.shoot&&!b.shootT).forEach(b=>later('h'+b.id+S.key,()=>{const t=pick(alive());if(t)bput(`players/${b.id}/shootT`,t.id)}));
  if(S.phase==='night'&&S.step&&S.key){
    bots.filter(b=>b.alive).forEach(b=>{
      const nc=stepCfg(b.role,S.step);
      if(nc&&!(nc.once&&b.used)&&!exhausted(nc,b.spent)){
        if(ACT[b.id]?.key===S.key)return;
        later('a'+S.key+b.id,()=>{if(!S||S.key===undefined)return;const v=botChoice(b);bput(`act/${b.id}`,{key:S.key,t:v});if(nc.group&&R[b.role].pack)bput(`pack/${b.id}`,{key:S.key,t:v})});
      }else if(!(SUS[b.id]||{})[S.key]){
        later('s'+S.key+b.id,()=>{const t=pick(A.filter(x=>x.id!==b.id));if(t&&S.key)bput(`sus/${b.id}/${S.key}`,t.id)});
      }
    });
  }
  if(S.phase==='day'&&!S.hunt){
    const vk=VOTE?VOTE.opener+VOTE.target+(VOTE.at||'')+S.n:'';
    /* Acciones de día (por ejemplo, el agua bendita): cada día, un bot con acción disponible la usa con 35 % de probabilidad.
       Se decide una sola vez por bot y por día. Así la simulación también prueba esas fichas. */
    bots.filter(b=>b.alive&&R[b.role]?.day&&!(R[b.role].day.once&&b.used)&&!DACT[b.id]).forEach(b=>later('d'+b.id+S.n+(MEM.g||''),()=>{
      const dc=R[b.role]?.day;if(!dc||!S||S.phase!=='day'||Math.random()>=.35)return;
      const t=pick(dc.targets(b.id,alive(),ctxOf(b)));if(t)bput(`dact/${b.id}`,t.id);
    }));
    if(VOTE&&VOTE.status==='second'){const c=bots.find(b=>b.alive&&b.id!==VOTE.opener&&b.id!==VOTE.target);if(c)later('2'+vk,()=>voteTx(v=>v&&v.status==='second'?{...v,status:'voting',second:c.id}:undefined))}
    if(VOTE&&VOTE.status==='voting')bots.filter(b=>b.alive&&!b.novote&&(VOTE.votes||{})[b.id]===undefined).forEach(b=>later('v'+vk+b.id,()=>bput(`ballots/${b.id}`,{at:VOTE.at,v:Math.random()<.55?1:0})));
    /* Autojuego: si no hubo votación hoy, un bot abre una; después de la votación, la mesa se va a dormir. */
    if(AUTO&&!VOTE){
      const k='auto'+S.n+'|'+(S.res?S.res.at:'0')+(MEM.g||'');
      if(S.res)later(k,()=>{if(!VOTE&&S.phase==='day'){goSleep=true;ping()}});
      else{const bs=bots.filter(b=>b.alive);if(bs.length)later(k,()=>{const o=pick(bs),ts=alive().filter(x=>x.id!==o.id);if(ts.length&&!VOTE)voteTx(c=>c?undefined:{opener:o.id,target:pick(ts).id,status:'second',at:Date.now()})})}
    }
  }
}

/* ---------- Lógica del juego (solo corre en la mesa) ---------- */
/* Mantiene al día los datos privados derivados de cada jugador: manada, compañeros, rol del amante,
   si el poder de su rol ya se gastó (por rol, en mem/used) y su objetivo de la noche anterior (por rol, en mem/last). */
async function syncSecrets(){
  const all=ls(),pk=all.filter(x=>R[x.role]?.pack).map(x=>x.id),U=MEM.used||{},LA=MEM.last||{},u={};
  all.forEach(x=>{
    const b=`rooms/${code}/secret/${x.id}/`,isP=!!R[x.role]?.pack,kin=kinOf(all,x);
    u[b+'pack']=isP||null;
    u[b+'mates']=isP&&pk.length>1?pk.filter(i=>i!==x.id):null;
    u[b+'kin']=kin.length?kin:null;
    /* Rol de cada vinculado, para los vínculos que lo muestran (amantes). */
    const lr=Object.fromEntries(Object.entries(x.links||{}).filter(([t,o])=>LINKS[t]?.showRole&&P(o)).map(([t,o])=>[t,P(o).role]));
    u[b+'linkRoles']=Object.keys(lr).length?lr:null;
    u[b+'used']=U[x.role]===true?true:null;
    /* Acciones de un solo uso por separado (pociones): mem/used/{rol} = {heal:true,...} */
    u[b+'spent']=U[x.role]&&typeof U[x.role]==='object'?U[x.role]:null;
    /* Quien ve a la manada sin ser parte (Esbirro). */
    u[b+'wolves']=R[x.role]?.seesPack?(pk.length?pk:null):null;
    u[b+'last']=LA[x.id]||LA[x.role]||null;
  });
  await update(ref(db),u);
}

async function startGame(){
  const ids=Object.keys(PL),deck=buildDeck(ids.length,CFG.wolves,spList());
  const u={[`rooms/${code}/mem`]:{g:Date.now()},[`rooms/${code}/chron`]:null,
    [`rooms/${code}/cfg`]:{docNoRepeat:!!CFG.docNoRepeat,timer:CFG.timer?CFG.tmin:0,turn:CFG.turn||0,vtime:CFG.vtime||0,reveal:!!CFG.reveal,openVote:!!CFG.openVote,deck:deckCount(deck)}};
  pre=null;LOG=[];PUB=[];paused=false;dayRem=null;voteEnd=null;voteRem=null;voteAt=0;dropReq=null;
  ids.forEach((id,i)=>{u[`rooms/${code}/secret/${id}`]={role:deck[i]}});
  await update(ref(db),u);
  await syncSecrets();
  LOGH=mk('h',{p:'deal'});
  ls().forEach(x=>log(mk('deal',{n:x.name,g:x.g,r:x.role})));
  await put('s',{phase:'roles'});AMB.fx('reparto');
  await until(()=>ls().every(p=>p.ready));
  await loop(1,null);
}

/* last = último anuncio. Si la partida termina, se dice entero antes de anunciar al ganador. */
async function loop(N,msg){
  let last='';
  while(true){
    if(!msg){msg=await night(N);if(winner()){last=msg;break}}
    last=await day(msg,N);
    if(winner())break;
    N++;msg=null;last='';
  }
  const w=winner();
  LOGH=mk('h',{p:'end'});log(mk('win',{w}));
  await update(ref(db),{[`rooms/${code}/reveal`]:Object.fromEntries(ls().map(x=>[x.id,x.role])),[`rooms/${code}/chron`]:LOG});
  await put('s',{phase:'end',winner:w,msg:last||''});
  /* pre tiene el anuncio pendiente (si la pantalla de muertes ya lo dijo, está vacío). */
  const p0=pre;pre=null;
  AMB.fx(w==='aldea'?'victoria-aldea':w==='lobos'?'victoria-lobos':'victoria-otros');await nap(1500);
  const wl=lines().win[w];
  await say([p0||'',wl?pick(wl):winText(w)]);
}

async function resumeHost(){
  await until(()=>S&&Object.keys(PL).length&&memLoaded&&secLoaded&&cfgLoaded);
  await sleep(800);
  /* Un disparo del Cazador o un aviso nocturno a medias no se pueden retomar: se limpian para que ninguna pantalla quede trabada. */
  const u={};ls().forEach(x=>{
    if(x.shoot||x.shootT){u[`rooms/${code}/players/${x.id}/shoot`]=null;u[`rooms/${code}/players/${x.id}/shootT`]=null}
    if(x.info)u[`rooms/${code}/secret/${x.id}/info`]=null;
    if(x.victim)u[`rooms/${code}/secret/${x.id}/victim`]=null;
  });
  if(Object.keys(u).length)await update(ref(db),u);
  susTxt=S.sus||'';LOG=arr(MEM.log);PUB=arr(MEM.pub);paused=false;dayRem=null;voteEnd=null;voteRem=null;voteAt=0;dropReq=null;
  const p=S.phase,n=S.n||1;
  if(p==='roles'){await until(()=>ls().every(x=>x.ready));loop(1,null)}
  /* Noche: si el amanecer ya se resolvió por completo, se pasa al día; si no, night() retoma desde el último turno terminado. */
  else if(p==='night'){const rs=!!(MEM.night&&MEM.night.resolved);loop(n,rs?mk('dawn1'):null)}
  else if(p==='day')loop(n,S.msg);
}

/* Muertes en cadena. list: [{id, why(nombre)->texto, cause}].  cause: 'night' | 'lynch' | 'dayfx' | 'link' | 'shot'.
   Aplica los vínculos (LINKS: morir con la pareja o cambiar de rol) y el gancho onDeath de cada ficha (disparo del Cazador).
   ann(textos, muertes): anuncia lo que todavía no se dijo. Se llama justo antes de cada turno del Cazador,
   así primero se anuncia quién murió y recién después dispara.
   Devuelve {all: todos los anuncios, rest: los que faltan anunciar, dead: [{name,text}] de esos que faltan}. */
async function kill(list,ann){
  const all=[];let conv=false,rest=[],dead=[];
  /* El orden (cadena de amantes, luego los disparos) lo decide deathChain en engine.js; acá van Firebase, el narrador y la crónica. */
  await deathChain(ls(),list,{
    die:async(p,e)=>{
      const id=p.id;
      await put(`players/${id}/alive`,false);
      if(e.cause==='lynch')await put(`players/${id}/lynched`,true);
      /* why(nombre) devuelve el mensaje de la muerte; se le suma el rol si la regla de revelar está activa. */
      const w=e.why||(e.cause==='shot'?n=>mk('shot',{n,s:PL[e.by]?.name}):n=>mk('ldeath',{l:e.link,n}));
      const tx=[w(p.name,p.g)];
      if(CFGR.reveal){await put(`players/${id}/shown`,p.role);tx.push(mk('was',{r:p.role,g:p.g}))}
      all.push(...tx);rest.push(...tx);dead.push({name:p.name,text:tx});log(CFGR.reveal?tx:[...tx,mk('wasp',{r:p.role,g:p.g})]);
    },
    convert:async(id,r,type)=>{
      conv=true;
      await update(ref(db),{[`rooms/${code}/secret/${id}/role`]:r,[`rooms/${code}/secret/${id}/links/${type}`]:null,[`rooms/${code}/secret/${id}/linksAt/${type}`]:null});
      log(mk('lconv',{n:PL[id]?.name,g:PL[id]?.g,r,l:type}));
      await put(`secret/${id}/note`,[mk('lconvnote',{r,g:PL[id]?.g,l:type}),R[r].pack?mk('packnext'):null].filter(Boolean));
    },
    /* Antes de cada disparo se anuncia lo que falta, así primero se sabe quién murió y recién después dispara. */
    shoot:async h=>{
      if(ann&&rest.length){await ann(rest,dead);rest=[];dead=[]}
      const t=await hunt(h);
      if(t){AMB.fx('disparo');log(mk('shotlog',{n:h.name,t:PL[t]?.name}))}
      else log(mk('noshot',{n:h.name}));
      return t;
    }
  });
  if(conv)await syncSecrets();
  return {all,rest,dead};
}

/* Espera a que termine un turno nocturno o disparo (doneFn() || skip || tiempo límite), soportando pausa/reanudación. */
async function waitTurn(lim,doneFn){
  skip=false;let rem=lim?lim*1000:0,end=rem?Date.now()+rem:0,to=false,tt=0;
  const arm=()=>{clearTimeout(tt);if(rem>0&&!paused){end=Date.now()+rem;tt=setTimeout(()=>{to=true;ping()},rem)}};
  arm();
  pauseHook=()=>{
    if(paused){clearTimeout(tt);if(lim)rem=Math.max(1000,end-Date.now());update(ref(db,`rooms/${code}/s`),{paused:true,...(lim?{tl:null}:{})}).catch(()=>{})}
    else{const sec=lim?Math.ceil(rem/1000):null;if(lim&&S?.key)stepSeen[S.key]=Date.now();update(ref(db,`rooms/${code}/s`),{paused:null,...(lim?{tl:sec}:{})}).catch(()=>{});arm()}
  };
  await until(()=>skip||(!paused&&(to||doneFn())));
  pauseHook=null;paused=false;clearTimeout(tt);skip=false;
}
/* Turno del Cazador: el narrador lo anuncia y, cuando termina de hablar, su celular muestra a quién puede llevarse
   (así el tiempo límite no corre mientras habla el narrador). Devuelve el id elegido, o null. */
async function hunt(p){
  const id=p.id,lim=turnLimit(),m=mk('hunt',{r:p.role,n:p.name,g:p.g,s:lim||0}),base={phase:S.phase,n:S.n,hunt:true,msg:m,sus:S.sus||null,until:S.until||null,res:S.res||null,pub:PUB.length?PUB:null};
  await put('s',base);
  await say(m);
  await put('s',{...base,key:'hunt'+id+(S.n||0),tl:lim||null});
  /* Se borra cualquier elección anterior, así nadie puede dejar un disparo "cargado" de antemano. */
  await put(`players/${id}/shootT`,null);
  await put(`players/${id}/shoot`,true);
  await waitTurn(lim,()=>!!PL[id]?.shootT);
  const t=PL[id]?.shootT||null;
  await put(`players/${id}/shoot`,null);await put(`players/${id}/shootT`,null);
  return t&&PL[t]?.alive?t:null;
}

/* Cambia el rol de un jugador en el momento y le avisa en privado (con sus compañeros, si entra a la manada). note es un mensaje (mk). */
async function setRole(id,role,note){
  await put(`secret/${id}/role`,role);await syncSecrets();
  await put(`secret/${id}/note`,[note,R[role]?.pack?mk('mates',{t:packNames(id)}):null].filter(Boolean));
}

/* Un turno de la noche: llama al rol, espera su acción (con tiempo límite), la registra y lo despide.
   Si el rol es de grupo (manada), votan juntos y cuenta la mayoría; si no, cada copia del rol actúa por separado.
   Devuelve los tipos de vínculo creados en este turno, para despertar a los vinculados. */
async function runStep(N,k,q){
  const r=R[k].night,key=N+k,grp=!!r.group,used=MEM.used||{};
  const live=alive().filter(p=>{const c=stepCfg(p.role,k);return c&&!(c.once&&used[p.role]===true)&&!exhausted(c,used[p.role])});
  /* Bruja: antes de despertarla, se le avisa a quién atacaron los lobos esta noche. */
  if(r.effect==='witch'){
    const vic=q.filter(e=>e.type==='kill'&&R[e.by]?.pack).map(e=>e.t)[0]||null;
    for(const w of live)await put(`secret/${w.id}/victim`,vic);
  }
  const open=mk('open',{r:k}),close=mk('close',{r:k});
  const lim=live.length?turnLimit():0;let notice=null;
  let to=false;
  /* Primero el narrador llama al rol; recién cuando termina de hablar se abre la grilla y empieza a correr el tiempo límite. */
  await put('s',{phase:'night',n:N,msg:open});
  if(R[k].pack){AMB.howl();await nap(1400)}
  const rl=RT(k).night.lines;
  await say([rl&&rl.length?pick(rl):'',open]);
  await put('s',{phase:'night',n:N,step:k,key,msg:open,tl:lim||null});
  if(live.length){
    let tm=0,packTo=false;
    /* Solo cuentan las elecciones válidas (validChoice en engine.js): una trampa se ignora como si no hubiera elegido. */
    const A0=alive(),okAct=p=>{const a=ACT[p.id];return !!a&&a.key===key&&validChoice(stepCfg(p.role,k),a.t,p.id,A0,ctxOf(p),{victim:(SEC[p.id]||{}).victim,spent:used[p.role]})};
    const voted=()=>live.every(okAct);
    const cur=()=>live.filter(okAct).map(p=>ACT[p.id].t);
    if(grp&&live.length>1){
      /* Varios en la manada: se espera a que coincidan. Si todos votaron y no coinciden, tienen 25 segundos más; después decide la mayoría. */
      await waitTurn(lim,()=>{if(packTo||(voted()&&unanimous(cur())))return true;if(voted()&&!tm)tm=setTimeout(()=>{packTo=true;ping()},FAST?2500:25000);return false});
    }else await waitTurn(lim,voted);
    clearTimeout(tm);
    const acted=live.filter(okAct);
    if(!acted.length)log(mk('noact',{r:k}));
    const infos=[],usedOnce=new Set(),spentLocal={};
    for(const unit of grp?(acted.length?[acted]:[]):acted.map(a=>[a])){
      const ids=unit.map(x=>x.id),eff=r.effect;
      const t=grp?tally(unit.map(x=>ACT[x.id].t)):ACT[ids[0]].t;
      if(isBlocked(q,ids)){
        log(mk('blocked',{r:k}));
        if(eff==='inspect'||eff==='compare')infos.push([ids[0],mk('blind')]);
        continue;
      }
      if(t==='none'||(r.pick===2&&!Array.isArray(t))){log(mk('idle',{r:k}));continue}
      if(r.once){if(usedOnce.has(k)){log(mk('idle',{r:k}));continue}usedOnce.add(k);q.push({type:'used',by:k})}
      if(eff==='link'){
        /* Dos objetivos: quedan vinculados entre sí. Uno: quien actúa queda vinculado a su objetivo. */
        const L=LINKS[r.link],[a,b]=Array.isArray(t)?t:[ids[0],t],u={};
        u[`rooms/${code}/secret/${a}/links/${r.link}`]=b;u[`rooms/${code}/secret/${a}/linksAt/${r.link}`]=N;
        if(L.mutual){u[`rooms/${code}/secret/${b}/links/${r.link}`]=a;u[`rooms/${code}/secret/${b}/linksAt/${r.link}`]=N}
        log(mk('chron',{r:k,t:nmA(t)}));
        await update(ref(db),u);await syncSecrets();
        if(L.notice)notice=mk('notice',{l:r.link});
      }else if(eff==='inspect'){
        const tp=P(t);
        /* Lo que ve la investigación respeta los disfraces (seen en engine.js). */
        if(tp){const sn=seen(tp),txt=r.reveal==='team'?mk('inspT',{n:tp.name,g:tp.g,t:sn.team}):mk('insp',{n:tp.name,g:tp.g,r:sn.role});log([mk('chron',{r:k,t:[tp.name]}),mk('result'),txt]);infos.push([ids[0],txt])}
      }else if(eff==='compare'){
        const [a,b]=t.map(P);
        if(a&&b){const txt=mk('cmp',{a:a.name,b:b.name,same:seen(a).team===seen(b).team});log([mk('chron',{r:k,t:nmA(t)}),mk('result'),txt]);infos.push([ids[0],txt])}
      }else if(eff==='choose'){
        /* Elegir entre opciones (Perro lobo): la opción convierte al jugador en un rol. */
        const op=(r.options||[]).find(o=>o.id===t);
        if(op){log(mk('chron',{r:k,o:op.id}));await setRole(ids[0],op.role,mk('chose',{by:k,o:op.id,g:PL[ids[0]]?.g,r:op.role}))}
      }else if(eff==='copy'){
        /* Copiar el rol de otro (Doble). */
        const tp=P(t);
        if(tp){log([mk('chron',{r:k,t:[tp.name]}),mk('nowis',{r:tp.role,g:PL[ids[0]]?.g})]);await setRole(ids[0],tp.role,mk('copied',{n:tp.name,g:PL[ids[0]]?.g,r:tp.role}))}
      }else if(eff==='witch'){
        /* Bruja: 'heal' = poción de vida sobre la víctima; un id = poción de muerte sobre esa persona. Cada poción, una vez (compartida con copias). */
        const rk=unit[0].role,loc=spentLocal[rk]||(spentLocal[rk]={}),sp={...((MEM.used||{})[rk]||{}),...loc},vic=(SEC[ids[0]]||{}).victim;
        if(t==='heal'){
          if(vic&&!sp.heal){loc.heal=true;log(mk('wheal',{t:nmA(vic)}));q.push({type:'protect',t:vic,prio:10,by:k,who:ids},{type:'used',by:k,charge:'heal'})}
        }else if(!sp.kill){loc.kill=true;log(mk('wkill',{t:nmA(t)}));q.push({type:'kill',t,prio:r.prio||35,by:k,who:ids},{type:'used',by:k,charge:'kill'})}
      }else{log(mk('chron',{r:k,t:nmA(t)}));q.push({type:eff,t,prio:r.prio||0,by:k,who:ids})}
    }
    /* Resultados de investigaciones: cada uno ve el suyo unos segundos. */
    if(infos.length){
      for(const [id,txt] of infos)await put(`secret/${id}/info`,txt);
      await nap(6000);
      for(const [id] of infos)await put(`secret/${id}/info`,null);
    }
  }else await nap(3000+Math.random()*2500);
  if(r.effect==='witch')for(const w of live)await put(`secret/${w.id}/victim`,null);
  await put('s',{phase:'night',n:N,msg:close});await say(close);
  if(notice){await put('s',{phase:'night',n:N,msg:notice});await say(notice)}
  await nap(900);
}

/* La noche guarda su progreso en mem/night (turnos terminados y acciones registradas).
   Si la mesa se reinicia, se retoma desde el último turno terminado en lugar de empezar de cero. */
async function night(N){
  const sv0=MEM.night&&MEM.night.N===N?MEM.night:null;
  const q=sv0?arr(sv0.q):[],done=new Set(sv0?arr(sv0.done):[]);
  const ck=()=>put('mem/night',{N,q,done:[...done]});
  LOGH=mk('h',{p:'night',n:N});
  if(!sv0){
    const prevSil=arr(MEM.silenced);
    if(prevSil.length){
      const cu={[`rooms/${code}/mem/silenced`]:null};
      prevSil.forEach(id=>{if(PL[id]&&!PL[id].spared)cu[`rooms/${code}/players/${id}/novote`]=null});
      await update(ref(db),cu);
    }
    await put('pack',null);await ck();
    const nl=mk('line',{g:'night',i:pickI(lines().night)});AMB.fx('anochecer');
    await put('s',{phase:'night',n:N,msg:nl});await say(nl);await nap(1200);
  }else{
    const m=mk('resume');
    await put('s',{phase:'night',n:N,msg:m});await say(m);await nap(800);
  }
  for(const k of nightSteps(new Set(ls().map(p=>p.role)),N)){
    if(done.has(k))continue;
    await runStep(N,k,q);
    done.add(k);await ck();
  }
  await put('s',{phase:'night',n:N,msg:mk('dawn0')});AMB.fx('amanecer');await nap(1200);await say(pick(lines().dawn));
  /* Sospechas de la grilla nocturna: se cuentan las de esta noche y se muestran en la mesa durante el día. */
  const re=new RegExp('^'+N+'[a-z]'),cnt={};
  Object.values(SUS).forEach(m=>Object.entries(m||{}).forEach(([k,t])=>{if(re.test(k)&&PL[t])cnt[t]=(cnt[t]||0)+1}));
  susTxt=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([id,c])=>`${PL[id].name} (${c})`).join(', ');
  await put('sus',null);
  /* Resolución pura (engine.js) y aplicación de sus resultados. */
  const roles=Object.fromEntries(alive().map(p=>[p.id,p.role])),s=resolveNight(q,roles,MEM.hits||{});
  const lastMap={};q.filter(e=>e.by&&typeof e.t==='string').forEach(e=>(e.who||[]).forEach(id=>{lastMap[id]=e.t}));
  const u={[`rooms/${code}/mem/last`]:lastMap,[`rooms/${code}/mem/hits`]:s.hits,[`rooms/${code}/mem/silenced`]:s.silenced.length?s.silenced:null};
  s.silenced.forEach(id=>{if(PL[id])u[`rooms/${code}/players/${id}/novote`]=true});
  q.filter(e=>R[e.by]?.night?.once&&!e.charge).forEach(e=>u[`rooms/${code}/mem/used/${e.by}`]=true);
  q.filter(e=>e.type==='used'&&e.charge).forEach(e=>u[`rooms/${code}/mem/used/${e.by}/${e.charge}`]=true);
  Object.entries(s.roles).forEach(([id,r])=>{if(roles[id]!==r)u[`rooms/${code}/secret/${id}/role`]=r});
  await update(ref(db),u);
  await syncSecrets();
  for(const [a,b] of s.swaps){
    log(mk('swapped',{a:PL[a].name,b:PL[b].name}));
    for(const id of [a,b]){const r=P(id).role;await put(`secret/${id}/note`,[mk('swapnote',{r,g:PL[id]?.g}),R[r].pack?mk('mates',{t:packNames(id)}):null].filter(Boolean))}
  }
  for(const id of s.converted){
    const r=s.roles[id];log(mk('converted',{n:PL[id].name,g:PL[id].g,r}));
    await put(`secret/${id}/note`,[mk('convnote',{r,g:PL[id]?.g}),...(R[r].pack?[mk('convpack'),mk('mates',{t:packNames(id)})]:[])]);
  }
  for(const [t,g] of s.guarded)log(mk('guarded',{g:PL[g].name,n:PL[t].name}));
  s.saved.filter(id=>!s.guarded.some(([t])=>t===id)).forEach(id=>log(mk('protected',{n:PL[id].name})));
  for(const id of s.immune)log(mk('immune',{n:PL[id].name,g:PL[id].g}));
  for(const id of s.resisted){log(mk('resisted',{n:PL[id].name}));await put(`secret/${id}/note`,mk('resnote'))}
  for(const id of s.silenced){log(mk('silenced',{n:PL[id].name,g:PL[id].g}));if(!s.swaps.some(p=>p.includes(id))&&!s.converted.includes(id))await put(`secret/${id}/note`,mk('silnote'))}
  /* Pantalla de muertes: la primera con la frase del amanecer; si el Cazador dispara, otra después con lo que provocó. */
  let first=true;
  const ann=async(tx,d)=>{await showDeaths(d,[first?pick(lines().dead):'',...tx],!first);first=false};
  const k=await kill(s.dead.map(d=>({id:d.id,why:(n,g)=>mk('kill',{by:d.by,n,g}),cause:'night'})),ann);
  if(k.rest.length)await ann(k.rest,k.dead);
  pubLog(k.all.length?k.all:mk('nodeath'));
  await put('mem/night/resolved',true);
  pre=k.all.length?'':pick(lines().none);
  return k.all.length?k.all:mk('nodeath');
}

/* Acción de día pendiente. La mesa también la revisa: objetivo vivo y permitido, y poder sin gastar. */
const dayOk=p=>{const dc=R[p.role]?.day,t=DACT[p.id];return !!dc&&typeof t==='string'&&!(dc.once&&(MEM.used||{})[p.role]===true)&&dc.targets(p.id,alive(),ctxOf(p)).some(x=>x.id===t)};
const dayReq=()=>ls().find(p=>DACT[p.id]&&p.alive&&dayOk(p));
const staleDact=()=>Object.keys(DACT).filter(id=>DACT[id]&&(!P(id)?.alive||!dayOk(P(id))));
/* La votación termina cuando votaron todos los vivos conectados habilitados; la mesa también puede cerrarla a mano. */
const voteDone=()=>{const v=alive().filter(p=>p.online!==false&&!p.novote);return v.length>0&&v.every(p=>(VOTE.votes||{})[p.id]!==undefined)};

/* Devuelve el último anuncio del día. Si hay ganador, no lo dice: lo dice loop() junto con el resultado. */
async function day(msg,N){
  LOGH=mk('h',{p:'day',n:N});
  await put('mem/night',null);
  /* Si la mesa se reinició en pleno día, se conserva el temporizador que ya corría. */
  dayEnd=S&&S.phase==='day'&&S.n===N&&S.until?S.until:CFGR.timer?Date.now()+CFGR.timer*60000:null;
  dayRem=null;voteEnd=null;voteRem=null;voteAt=0;paused=false;
  const dayS=(m0,res=null)=>({phase:'day',msg:m0,n:N,sus:susTxt||null,until:paused?null:(dayEnd||null),rem:paused?dayRem:null,vuntil:paused?null:(voteEnd||null),vrem:paused?voteRem:null,paused:paused||null,res,pub:PUB.length?PUB:null});
  await put('s',dayS(msg,null));
  const sp=pre===null?msg:pre;pre=null;
  if(winner()){pre=sp;return msg}
  say([sp||'',pick(lines().debate)]);
  /* Anuncio por partes: kill lo usa antes de cada disparo del Cazador. extra (el recuento de votos) se dice con el primero. */
  const annDay=(extra,res)=>{const f=async tx=>{const t=f.said?tx:[...tx,...extra];f.said=true;await put('s',dayS(t,res));await say(t)};f.said=false;return f};
  while(true){
    await until(()=>goSleep||dropReq||dayReq()||staleDact().length||(!paused&&VOTE&&VOTE.status==='voting'&&(closeV||voteDone())));
    if(goSleep){goSleep=false;paused=false;dayRem=null;voteEnd=null;voteRem=null;voteAt=0;return ''}
    const stD=staleDact();
    if(!dropReq&&!dayReq()&&stD.length){for(const id of stD)await put(`dact/${id}`,null);continue}
    /* m: lo que queda escrito en pantalla.  sp: lo que todavía falta decir en voz alta. */
    let m,sp,res=null;
    if(dropReq){
      const id=dropReq;dropReq=null;
      if(!PL[id]||!PL[id].alive)continue;
      const an=annDay([],null);
      const k=await kill([{id,why:(n,g)=>mk('dropped',{n,g}),cause:'drop'}],an);
      m=k.all.length?k.all:mk('nothing');sp=k.all.length?k.rest:m;
      pubLog(m);
    }else{
      const dp=dayReq();
      if(dp){
        const id=dp.id,tg=DACT[id],dc=R[dp.role].day;
        await put(`dact/${id}`,null);
        if(dc.once)await put(`mem/used/${dp.role}`,true);
        await syncSecrets();
        log(mk('dchron',{r:dp.role,t:[PL[tg]?.name||'?']}));
        /* s=1: murió el objetivo (era lobo); s=0: murió quien actuó. */
        const fx=DAYFX[dc.effect](P(id),P(tg)),an=annDay([],null);
        const k=fx.dies?await kill([{id:fx.dies,why:n=>mk('dayfx',{e:dc.effect,s:fx.dies===tg?1:0,n}),cause:'dayfx'}],an):{all:[],rest:[]};
        m=k.all.length?k.all:mk('nothing');sp=k.all.length?k.rest:m;
        pubLog(m);
      }else{
        closeV=false;voteEnd=null;voteRem=null;voteAt=0;
        const v=VOTE,A=alive(),vr=voteResult(v.votes,A),tn=PL[v.target]?.name||'?',tg=PL[v.target]?.g;
        VOTE=VRAW=null;await put('vote',null);await put('ballots',null);
        AMB.fx(vr.out?'eliminado':'salvado');
        log(mk('votelog',{t:tn,g:tg,y:vr.yes,no:vr.no,m:vr.miss,out:vr.out}));
        res={t:tn,...(tg?{g:tg}:{}),...vr,at:Date.now()};
        if(CFGR.openVote){const vs=v.votes||{},by=x=>A.filter(p=>vs[p.id]===x).map(p=>p.name);res.yn=by(1);res.nn=by(0)}
        const tally=mk('tally',{y:vr.yes,no:vr.no,m:vr.miss}),an=annDay([tally],res);
        let o;
        if(!vr.out)o=[mk('saved',{n:tn})];
        else{
          /* Gancho onLynch de la ficha: algunos roles sobreviven a la primera votación (y pueden quedar revelados o sin voto). */
          const tp=P(v.target),lo=tp?lynchOutcome(tp):{dies:true};
          if(lo.dies){const k=await kill([{id:v.target,why:(n,g)=>mk('lynched',{n,g}),cause:'lynch'}],an);o=k.all;if(an.said)sp=k.rest}
          else{
            const w={[`rooms/${code}/players/${v.target}/spared`]:true};
            if(lo.reveal)w[`rooms/${code}/players/${v.target}/shown`]=tp.role;
            if(lo.noVote)w[`rooms/${code}/players/${v.target}/novote`]=true;
            await update(ref(db),w);
            const tx=[mk('spare',{r:tp.role,n:tn,g:tg}),lo.reveal?mk('was',{r:tp.role,g:tg}):null].filter(Boolean);
            log(tx);o=tx;
          }
        }
        m=[...o,tally];
        pubLog(m);
        /* Si ya se anunció antes del disparo (con el recuento), solo falta decir lo que pasó después. */
        if(sp===undefined)sp=m;
      }
    }
    if(VOTE&&((PL[VOTE.target]&&!PL[VOTE.target].alive)||(VOTE.status==='second'&&PL[VOTE.opener]&&!PL[VOTE.opener].alive))){VOTE=VRAW=null;voteEnd=null;voteRem=null;voteAt=0;await put('vote',null);await put('ballots',null)}
    await put('s',dayS(m,res));
    const hasSp=(Array.isArray(sp)?sp:[sp]).length>0;
    if(winner()){pre=hasSp?sp:'';return m}
    if(hasSp)say(sp);
  }
}

/* Revancha: se conservan los jugadores y se borra todo lo de la partida anterior. Se vuelve a la sala de espera. */
async function rematch(){
  const u={},b=`rooms/${code}/`,now=Date.now();
  ['secret','act','dact','sus','pack','vote','ballots','reveal','chron','mem','cfg'].forEach(k=>u[b+k]=null);
  Object.keys(PL).forEach(id=>{const pp=b+`players/${id}/`;u[pp+'alive']=true;u[pp+'ready']=false;u[pp+'shoot']=null;u[pp+'shootT']=null;u[pp+'shown']=null;u[pp+'spared']=null;u[pp+'novote']=null;u[pp+'lynched']=null});
  u[b+'createdAt']=now;u[b+'s']={phase:'lobby'};
  skip=false;goSleep=false;closeV=false;dropReq=null;paused=false;pauseHook=null;lv='';susTxt='';pre=null;dayEnd=null;dayRem=null;voteEnd=null;voteRem=null;voteAt=0;timerSaid=0;tickSaid=0;timerDrawn=null;stepSeen={};LOG=[];PUB=[];BOTQ.clear();
  await update(ref(db),u);
}

/* Limpieza: cada mesa anota en este dispositivo los códigos de las salas que creó. Al crear una sala nueva, borra las suyas
   que quedaron abiertas hace más de 12 horas (las más nuevas se conservan, por si hay otra partida en curso).
   No hay una lista pública de salas, así nadie puede ver los códigos de las salas abiertas.
   Si un código ya lo usa otra mesa, las reglas no la dejan leer ni borrar, y se olvida. */
const MINE='aw-mis-salas';
const mine=()=>{try{const a=JSON.parse(localStorage.getItem(MINE)||'[]');return Array.isArray(a)?a.filter(c=>typeof c==='string'&&/^[A-Z]{4}$/.test(c)):[]}catch(e){return []}};
async function sweep(){
  const keep=[];
  for(const c of mine()){
    if(c===code)continue;
    try{
      const t=(await get(ref(db,`rooms/${c}/createdAt`))).val();
      if(typeof t!=='number')continue;
      if(Date.now()-t<OLD){keep.push(c);continue}
      await set(ref(db,`rooms/${c}`),null);
    }catch(e){}
  }
  try{localStorage.setItem(MINE,JSON.stringify([...keep,code].slice(-20)))}catch(e){}
}

/* Salir: la mesa cierra la sala para todos; en la sala de espera un jugador se borra de la lista; en partida queda como "sin conexión" y puede volver desde el mismo dispositivo. */
document.getElementById('lv').onclick=()=>{if(confirm(T(isHost?'¿Cerrar la sala para todos los jugadores?':'¿Salir de la sala?')))leave()};
/* Idioma: lo elige cada dispositivo (inicio, barra superior o tarjeta del narrador) y se redibuja todo en el acto. */
document.getElementById('lg').onclick=()=>switchLang(LANG==='es'?'en':'es');
document.addEventListener('click',e=>{const g=e.target.closest('button[data-g]');if(g){e.preventDefault();pickGender(g.dataset.g);return}if(e.target.closest('[data-gq]')){e.preventDefault();genderSheet();return}const b=e.target.closest('[data-lang]');if(b){e.preventDefault();switchLang(b.dataset.lang)}});
/* Subtítulos de traducción: se guardan en este celular y se redibuja la pantalla para mostrarlos u ocultarlos. */
document.addEventListener('change',e=>{if(!e.target.matches('[data-bil]'))return;BIL=e.target.checked;try{localStorage.setItem('aw-bil',BIL?'1':'0')}catch(err){}if(code&&S)draw()});
function switchLang(l){
  if(l===LANG)return;
  setLang(l);loadV();staticText();
  if(!code){
    const c=document.getElementById('c')?.value||'',n=document.getElementById('n')?.value||'';
    home();const a=document.getElementById('c'),b=document.getElementById('n');if(a)a.value=c;if(b)b.value=n;return;
  }
  if(!S)return;
  $.innerHTML='';draw();
}
async function leave(msg,closed){
  if(VIEW){try{if(msg)sessionStorage.setItem('aw-msg',msg)}catch(e){}location.href=location.pathname;return}
  const c=code,m=me,h=isHost,ph=S&&S.phase;
  if(!closed&&c){
    let op;
    if(h)op=set(ref(db,`rooms/${c}`),null);
    else if(ph==='lobby'){const o=ref(db,`rooms/${c}/players/${m}/online`);op=onDisconnect(o).cancel().then(()=>set(ref(db,`rooms/${c}/players/${m}`),null))}
    else op=set(ref(db,`rooms/${c}/players/${m}/online`),false);
    await Promise.race([op.catch(()=>0),sleep(2500)]);
  }
  forget();
  try{if(msg)sessionStorage.setItem('aw-msg',msg)}catch(e){}
  location.reload();
}

async function boot(){
  staticText();
  $.innerHTML=`<div class="hero"><h1>Auto-Werewolf</h1><p class="sub">${T('Conectando…')}</p></div>`;
  try{
    if(TEST)await setPersistence(auth,browserSessionPersistence);
    await Promise.race([signInAnonymously(auth),sleep(10000).then(()=>{throw new Error('timeout')})]);
    me=auth.currentUser.uid;
  }catch(e){
    console.error(e);
    $.innerHTML=`<div class="hero"><h1>Auto-Werewolf</h1><p class="err">${T('No se pudo conectar con el servidor. Revisá tu conexión e intentá de nuevo.')}</p></div><button class="btn" id="rt">${T('Reintentar')}</button>`;
    on('rt',()=>location.reload());return;
  }
  if(VER){
    const s=await get(ref(db,`rooms/${VER}/s`)).catch(()=>null);
    if(s&&s.exists()){code=VER;VIEW=true;listen();return}
    try{const u=new URL(location.href);u.searchParams.delete('ver');history.replaceState(null,'',u)}catch(e){}
    return home(T('No existe esa sala.'));
  }
  const s0=ld();
  if(s0&&(!SALA||s0.code===SALA)&&(!SHARED_DECK||s0.isHost)){
    $.innerHTML=`<div class="hero" id="rcx"><h1>Auto-Werewolf</h1><p class="sub">${T('Reconectando con tu sala…')}</p></div><button class="btn alt" id="rc">${T('Cancelar y volver al inicio')}</button>`;
    let go=true;
    on('rc',()=>{go=false;forget();home()});
    let ok=false;
    try{
      const x=await Promise.race([Promise.all([get(ref(db,`rooms/${s0.code}/s`)),get(ref(db,s0.isHost?`rooms/${s0.code}/host`:`rooms/${s0.code}/players/${me}`))]),sleep(7000).then(()=>null)]);
      if(x){const [s,w]=x;ok=s.exists()&&(s0.isHost?w.val()===me:w.exists())}
    }catch(e){}
    if(!go)return;
    if(ok){
      code=s0.code;isHost=s0.isHost;
      if(isHost){
        /* La voz necesita un toque para volver a sonar después de recargar. */
        $.innerHTML=`${phase('vol',T('Sala {c}',{c:code}),`<p class="sub">${T('La sala sigue abierta. Tocá el botón para retomar la narración.')}</p>`)}<button class="btn" id="rs">${T('Reanudar narración')}</button><button class="btn alt" id="rx">${T('Cerrar la sala')}</button>`;
        on('rs',()=>{unlockAudio();keepAwake();listen();resumeHost()});
        on('rx',()=>{if(confirm(T('¿Cerrar la sala para todos los jugadores?')))leave()});
        return;
      }
      listen();
      setTimeout(()=>{if(go&&document.getElementById('rcx')){forget();location.reload()}},9000);
      return;
    }
    forget();
  }
  home();
}
boot();
