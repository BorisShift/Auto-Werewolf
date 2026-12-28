/* ============================================================
   Estado compartido de la sala, configuración y utilidades base.
   ============================================================ */
import {db,ref,set,runTransaction} from "./firebase.js";
import {R,specials,maxCopies,winner as winOf,parseDeck} from "./engine.js";
import {RT,rn} from "./i18n.js";
import {setFastSpeech} from "./speech.js";

/* Parámetros de la URL (?test, ?sim, ?ver=ABCD, ?sala=ABCD, ?mazo=...). */
export const QS=new URLSearchParams(location.search);
export const TEST=QS.has('test');
export const SIM=QS.has('sim');
export const VER=(QS.get('ver')||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);
export const SALA=(QS.get('sala')||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);
if(SALA){try{const u=new URL(location.href);u.searchParams.delete('sala');history.replaceState(null,'',u)}catch(e){}}

/* Contenedor principal con caché de innerHTML para evitar redibujos innecesarios. */
export const $=document.getElementById('app');
if($){
  const d=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
  Object.defineProperty($,'innerHTML',{set(h){if($._h===h)return;$._h=h;d.set.call($,h)},get(){return d.get.call($)}});
}
export const clean=()=>[...document.body.childNodes].forEach(n=>{if(n.nodeType===3&&n.textContent.trim())n.remove()});
clean();

export const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
export const on=(id,f)=>{const e=document.getElementById(id);if(e)e.onclick=f};
export const pick=a=>a[Math.floor(Math.random()*a.length)];
export const pickI=a=>Math.floor(Math.random()*a.length);
export const arr=v=>!v?[]:Array.isArray(v)?v.filter(x=>x!=null):Object.keys(v).sort((a,b)=>a-b).map(k=>v[k]);
export const okInt=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
export const cleanRoles=o=>{const r={};specials().forEach(k=>{const n=Math.min(maxCopies(k),Math.max(0,Math.floor(+(o||{})[k]||0)));if(n)r[k]=n});return r};

/* Configuración de la mesa (se recuerda en este dispositivo). */
export const CFG={wolves:1,roles:{vidente:1,doctor:1},docNoRepeat:true,safeFirst:false,maxVotes:0,timer:false,tmin:3,turn:45,vtime:0,stime:45,reveal:false,openVote:false};
try{
  const o=JSON.parse(localStorage.getItem('aw-cfg')||'null');
  if(o&&typeof o==='object'){
    if(okInt(o.wolves,1,20))CFG.wolves=o.wolves;
    if(o.roles&&typeof o.roles==='object')CFG.roles=cleanRoles(o.roles);
    ['docNoRepeat','safeFirst','timer','reveal','openVote'].forEach(k=>{if(typeof o[k]==='boolean')CFG[k]=o[k]});
    if(okInt(o.maxVotes,0,10))CFG.maxVotes=o.maxVotes;
    if(okInt(o.tmin,1,15))CFG.tmin=o.tmin;
    if(okInt(o.turn,0,180))CFG.turn=o.turn;
    if(okInt(o.vtime,0,180))CFG.vtime=o.vtime;
    if(okInt(o.stime,0,120))CFG.stime=o.stime;
  }
}catch(e){}
export const saveCfg=()=>{try{localStorage.setItem('aw-cfg',JSON.stringify(CFG))}catch(e){}};

/* Mazo compartido por enlace (?mazo=...): se aplica a CFG al abrir la app y se saca de la dirección. */
export const SHARED_DECK=(()=>{
  const raw=QS.get('mazo');if(!raw)return null;
  try{const u=new URL(location.href);u.searchParams.delete('mazo');history.replaceState(null,'',u)}catch(e){}
  const d=parseDeck(raw);if(!d)return null;
  CFG.wolves=d.wolves;CFG.roles=cleanRoles(d.roles);saveCfg();
  return d;
})();

/* Estado en vivo de la aplicación. */
export const APP={
  code:null,me:null,isHost:false,VIEW:false,FAST:SIM,AUTO:SIM,
  S:null,PL:{},SEC:{},ACT:{},DACT:{},REV:{},MEM:{},SUS:{},PACK:{},CFGR:{},CHRON:null,VOTE:null,
  VRAW:null,BAL:{},
  picking:false,goSleep:false,skip:false,closeV:false,dropReq:null,paused:false,pauseHook:null,
  sel:[],dayPick:false,lv:'',lastK:'',
  plLoaded:false,secLoaded:false,cfgLoaded:false,memLoaded:false,packSub:false,balSub:false,
  susTxt:'',showDeck:false,
  pre:null,dayEnd:null,dayRem:null,dayVotes:0,voteEnd:null,voteRem:null,voteAt:0,secEnd:null,secRem:null,secAt:0,
  timerSaid:0,tickSaid:0,timerDrawn:null,resAnim:0,resSeen:0,
  LOG:[],PUB:[],LOGH:'',stepSeen:{},
  card:false,cardT:0,cardAt:0,
  BIL:false,GEN:'',VIB:true
};
setFastSpeech(APP.FAST);
try{APP.BIL=localStorage.getItem('aw-bil')==='1'}catch(e){}
try{const g=localStorage.getItem('aw-trato');if(g==='m'||g==='f')APP.GEN=g}catch(e){}
try{APP.VIB=localStorage.getItem('aw-vib')!=='0'}catch(e){}
export const canVibrate=()=>typeof navigator!=='undefined'&&typeof navigator.vibrate==='function';
export const buzz=pat=>{if(!APP.VIB||APP.isHost||APP.VIEW||!canVibrate())return;try{navigator.vibrate(pat)}catch(e){}};

/* Ganchos registrados por app.js y bots.js para evitar dependencias circulares. */
export const hooks={draw:()=>{},leave:()=>{},startGame:()=>{},rematch:()=>{},togglePause:()=>{},botTick:()=>{}};

/* Pausas del narrador (acortadas en simulación rápida). */
export const nap=ms=>sleep(APP.FAST?ms*.12:ms);

/* Sesión en este dispositivo (12 horas). */
export const OLD=432e5;
const ST=(()=>{try{return TEST?sessionStorage:localStorage}catch(e){return null}})();
export const sv=()=>{try{ST.setItem('aw-session',JSON.stringify({code:APP.code,isHost:APP.isHost,t:Date.now()}))}catch(e){}};
export const ld=()=>{try{const o=JSON.parse(ST.getItem('aw-session'));return o&&Date.now()-o.t<OLD?o:null}catch(e){return null}};
export const forget=()=>{try{ST.removeItem('aw-session')}catch(e){}};

/* Sincronización reactiva (until / ping). */
const W=[];
let botT=0;
export const ping=()=>{
  W.slice().forEach(f=>f());
  if(SIM&&APP.isHost){clearTimeout(botT);botT=setTimeout(()=>hooks.botTick(),120)}
};
export const until=fn=>new Promise(r=>{const c=()=>{if(fn()){const i=W.indexOf(c);if(i>=0)W.splice(i,1);r()}};W.push(c);c()});

/* Escrituras a Firebase y consultas sobre jugadores. */
export const put=(p,v)=>set(ref(db,`rooms/${APP.code}/${p}`),v);
export const voteTx=f=>runTransaction(ref(db,`rooms/${APP.code}/vote`),f).catch(()=>{});
export const P=id=>APP.PL[id]?{id,...APP.PL[id],...(APP.SEC[id]||{})}:null;
export const ls=()=>Object.keys(APP.PL).map(P);
export const alive=()=>ls().filter(p=>p.alive);
export const nm=id=>esc(APP.PL[id]?.name);
export const winner=()=>winOf(ls());
export const ctxOf=p=>({mates:p.mates||[],kin:p.kin||[],last:p.last,charmed:p.charmedList||[],doused:p.dousedList||[],noRepeat:!!APP.CFGR.docNoRepeat,dead:ls().filter(x=>!x.alive)});
export const exhausted=(nc,spent)=>!!(nc&&nc.charges&&nc.charges.every(c=>(spent||{})[c]));
export const spOf=r=>specials().flatMap(k=>Array((r||{})[k]||0).fill(k));
export const spList=()=>spOf(CFG.roles);
export const shownName=x=>x.name+(x.shown&&R[x.shown]?` · ${rn(x.shown,x.g)}`:'');
export const emb=(k,sz='')=>{const r=RT(k);return r?`<span class="emb ${r.team}${sz?' '+sz:''}" aria-hidden="true">${esc(r.abbr||r.n[0])}</span>`:''};
export const packNames=ex=>ls().filter(x=>R[x.role]?.pack&&x.id!==ex&&x.alive).map(x=>x.name);
export const nmA=t=>(Array.isArray(t)?t:t?[t]:[]).map(i=>APP.PL[i]?.name||'?');
export const stepTxt=(role,step)=>{const r=R[role];return RT(r&&r.night&&(r.night.step||role)===step?role:step)?.night};
export const myG=()=>(APP.PL[APP.me]&&APP.PL[APP.me].g)||APP.GEN;
export const turnLimit=()=>APP.CFGR.turn?(APP.FAST?Math.min(APP.CFGR.turn,5):APP.CFGR.turn):0;
export const log=t=>{if(!APP.isHost)return;const l=APP.LOG[APP.LOG.length-1];if(l&&JSON.stringify(l.h)===JSON.stringify(APP.LOGH)&&JSON.stringify(l.t)===JSON.stringify(t))return;const e={h:APP.LOGH,t};APP.LOG.push(e);put(`mem/log/${APP.LOG.length-1}`,e).catch(()=>{})};
export const pubLog=t=>{if(!APP.isHost)return;const l=APP.PUB[APP.PUB.length-1];if(l&&JSON.stringify(l.h)===JSON.stringify(APP.LOGH)&&JSON.stringify(l.t)===JSON.stringify(t))return;const e={h:APP.LOGH,t};APP.PUB.push(e);put(`mem/pub/${APP.PUB.length-1}`,e).catch(()=>{})};
