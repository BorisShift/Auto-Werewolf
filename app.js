/* ============================================================
   Núcleo de Auto-Werewolf: conexión Firebase, ciclo de partida y arranque.
   Las vistas viven en host.js, player.js y view.js; los bots en bots.js;
   el estado compartido en state.js y los componentes comunes en ui.js.
   ============================================================ */
import {db,auth,APPCHECK_SITE_KEY,ref,set,get,update,onValue,onDisconnect,signInAnonymously,setPersistence,browserSessionPersistence} from "./firebase.js";
import {R,LINKS,stepCfg,validChoice,nightSteps,tally,unanimous,isBlocked,seen,resolveNight,deathChain,kinOf,DAYFX,voteResult,lynchOutcome,buildDeck,deckCount} from "./engine.js";
import {LANG,setLang,T,RT,mk,setGender,lines,winText} from "./i18n.js";
import {AMB} from "./audio.js";
import {unlockAudio,rptSync,repeatLast,loadV,say} from "./speech.js";
import {APP,CFG,TEST,SIM,VER,SALA,SHARED_DECK,$,clean,esc,sleep,nap,on,pick,pickI,arr,OLD,sv,ld,forget,ping,until,put,P,ls,alive,winner,ctxOf,exhausted,spList,packNames,nmA,myG,turnLimit,log,pubLog,buzz,hooks} from "./state.js";
import {ic,phase,langSw,bilSw,genSw,pickGender,genderSheet,staticText,vSay,showDeaths,syncDeathsView,showCue,syncCueView,presetSummary} from "./ui.js";
import {guideSheet} from "./guide.js";
import {botTick,clearBots} from "./bots.js";
import {drawHost} from "./host.js";
import {drawView} from "./view.js";
import {drawPlayer} from "./player.js";

/* ---------- Pantalla encendida (Wake Lock) ---------- */
let wl=null,wlAsk=false,wlOff=false;
const hasWL=()=>typeof navigator!=='undefined'&&'wakeLock' in navigator;
const wantAwake=()=>!wlOff&&!!APP.code&&(APP.isHost||APP.VIEW||(!!APP.S&&APP.S.phase!=='lobby'&&APP.S.phase!=='end'));
function syncAwakeUI(){
  const b=document.getElementById('wl');if(!b)return;
  const show=hasWL()&&!!APP.code&&(APP.isHost||APP.VIEW||(!!APP.S&&APP.S.phase!=='lobby'&&APP.S.phase!=='end'));
  b.hidden=!show;if(!show)return;
  const on0=!!wl&&!wlOff;
  b.innerHTML=ic('bulb');b.classList.toggle('wl',true);b.classList.toggle('on',on0);
  b.setAttribute('aria-pressed',String(on0));
  b.title=b.ariaLabel=T(on0?'Pantalla siempre encendida':'Pantalla encendida (desactivada)');
  b.onclick=()=>{wlOff=!wlOff;syncAwake();syncAwakeUI()};
}
async function keepAwake(){
  if(wl||wlAsk||!hasWL()||document.visibilityState!=='visible'||wlOff)return;
  wlAsk=true;
  try{wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null;syncAwakeUI()})}catch(e){}
  wlAsk=false;
  if(wl&&!wantAwake())syncAwake();
  syncAwakeUI();
}
function releaseAwake(){if(wl){const w=wl;wl=null;w.release().catch(()=>{})}syncAwakeUI()}
function syncAwake(){if(wantAwake())keepAwake();else releaseAwake()}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncAwake()});
document.addEventListener('pointerdown',()=>{if(!wl&&wantAwake())keepAwake()},{passive:true});

/* ---------- Aviso de conexión ---------- */
let offT=0;
function conn(ok){
  const el=document.getElementById('off');
  clearTimeout(offT);
  if(ok)el.classList.remove('on');
  else offT=setTimeout(()=>el.classList.add('on'),2000);
}
window.addEventListener('offline',()=>{if(APP.code)conn(false)});

/* ---------- Suscripción en tiempo real a la sala ---------- */
function listen(){
  const b=`rooms/${APP.code}`,L=(p,f)=>onValue(ref(db,b+p),f,e=>console.warn('Sin acceso a',p,e.message));
  const o=ref(db,b+`/players/${APP.me}/online`);
  onValue(ref(db,'.info/connected'),x=>{
    const ok=!!x.val();conn(ok);
    if(ok&&!APP.isHost&&!APP.VIEW){onDisconnect(o).set(false);set(o,true).catch(()=>{})}
  });
  let lastVibPh='',lastVibVote=0;
  L('/s',x=>{
    if(!x.exists()){if(!APP.isHost)leave(T('La mesa cerró la sala.'),true);return}
    const prev=APP.S;APP.S=x.val();
    const pk=`${APP.S.phase}|${APP.S.n||0}`;
    if(prev&&pk!==lastVibPh){
      lastVibPh=pk;
      if(APP.S.phase==='day')buzz([60,50,60]);
      else if(APP.S.phase==='roles')buzz([50]);
    }else if(!prev)lastVibPh=pk;
    draw();ping();
  });
  L('/players',x=>{APP.PL=x.val()||{};APP.plLoaded=true;draw();ping()});
  const mergeVote=()=>{APP.VOTE=APP.VRAW?{...APP.VRAW,votes:Object.fromEntries(Object.entries(APP.BAL).filter(([,x])=>x&&x.at===APP.VRAW.at).map(([id,x])=>[id,x.v]))}:null};
  const allBal=()=>{if(APP.balSub)return;APP.balSub=true;onValue(ref(db,b+'/ballots'),x=>{APP.BAL=x.val()||{};mergeVote();draw();ping()},()=>{APP.balSub=false;APP.BAL={};mergeVote();draw()})};
  L('/cfg',x=>{APP.CFGR=x.val()||{};APP.cfgLoaded=true;if(APP.CFGR.openVote&&!APP.isHost)allBal();draw()});
  if(APP.isHost){
    L('/secret',x=>{APP.SEC=x.val()||{};APP.secLoaded=true;draw();ping()});
    L('/act',x=>{APP.ACT=x.val()||{};ping()});
    L('/dact',x=>{APP.DACT=x.val()||{};ping()});
    L('/mem',x=>{APP.MEM=x.val()||{};APP.memLoaded=true;ping()});
    L('/sus',x=>{APP.SUS=x.val()||{};ping()});
    allBal();
  }else if(!APP.VIEW){
    L(`/ballots/${APP.me}`,x=>{if(!APP.balSub){APP.BAL={[APP.me]:x.val()};mergeVote();draw()}});
    L(`/secret/${APP.me}`,x=>{APP.SEC={[APP.me]:x.val()||{}};if(APP.SEC[APP.me].pack&&!APP.packSub){APP.packSub=true;onValue(ref(db,b+'/pack'),y=>{APP.PACK=y.val()||{};draw()},()=>{APP.packSub=false;APP.PACK={}})}draw()});
    L(`/act/${APP.me}`,x=>{APP.ACT={[APP.me]:x.val()};draw()});
    L(`/dact/${APP.me}`,x=>{APP.DACT={[APP.me]:x.val()};draw()});
    L(`/sus/${APP.me}`,x=>{APP.SUS={[APP.me]:x.val()||{}};draw()});
  }
  L('/reveal',x=>{APP.REV=x.val()||{};draw()});
  L('/chron',x=>{APP.CHRON=x.val();draw()});
  L('/vote',x=>{
    APP.VRAW=x.val();mergeVote();if(!APP.VOTE||APP.VOTE.status!=='voting')APP.closeV=false;
    if(APP.VOTE&&APP.VOTE.status==='voting'&&APP.VOTE.at!==lastVibVote){lastVibVote=APP.VOTE.at;buzz([80])}
    draw();ping();
    const VOTE=APP.VOTE,k=VOTE?VOTE.status+VOTE.target+(VOTE.at||''):'';
    if(APP.isHost&&VOTE&&APP.S?.phase==='day'&&APP.CFGR.maxVotes&&APP.dayVotes>=APP.CFGR.maxVotes){
      APP.VOTE=APP.VRAW=null;put('vote',null);put('ballots',null);return;
    }
    if(APP.isHost&&k!==APP.lv){
      APP.lv=k;
      if(VOTE&&VOTE.status==='second'){
        if(APP.CFGR.stime&&APP.secAt!==VOTE.at){
          APP.secAt=VOTE.at;
          if(APP.paused){APP.secRem=APP.CFGR.stime*1000;APP.secEnd=null;put('s/srem',APP.secRem).catch(()=>{})}
          else{APP.secEnd=Date.now()+APP.CFGR.stime*1000;APP.secRem=null;put('s/suntil',APP.secEnd).catch(()=>{})}
        }
      }else if(APP.secEnd||APP.secRem!=null||APP.secAt){
        APP.secEnd=null;APP.secRem=null;APP.secAt=0;
        if(APP.S&&APP.S.phase==='day')update(ref(db,`rooms/${APP.code}/s`),{suntil:null,srem:null}).catch(()=>{});
      }
      if(VOTE&&VOTE.status==='voting'){
        AMB.fx('votacion');
        if(APP.CFGR.vtime&&APP.voteAt!==VOTE.at){
          APP.voteAt=VOTE.at;
          if(APP.paused){APP.voteRem=APP.CFGR.vtime*1000;APP.voteEnd=null;put('s/vrem',APP.voteRem).catch(()=>{})}
          else{APP.voteEnd=Date.now()+APP.CFGR.vtime*1000;APP.voteRem=null;put('s/vuntil',APP.voteEnd).catch(()=>{})}
        }
      }else if(!VOTE&&(APP.voteEnd||APP.voteRem!=null||APP.voteAt)){
        APP.voteEnd=null;APP.voteRem=null;APP.voteAt=0;
        if(APP.S&&APP.S.phase==='day')update(ref(db,`rooms/${APP.code}/s`),{vuntil:null,vrem:null}).catch(()=>{});
      }
      if(VOTE)say(vSay());
    }
  });
}

/* ---------- Inicio e instalación PWA ---------- */
const newCode=()=>Array.from({length:4},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random()*24)]).join('');
function home(err=''){
  if(!err){try{err=sessionStorage.getItem('aw-msg')||'';sessionStorage.removeItem('aw-msg')}catch(e){}}
  document.body.dataset.ph='night';
  $.innerHTML=`<div class="home"><div class="hero"><span class="phi br">${ic('moon')}</span><h1>Auto-Werewolf</h1><p class="sub">${T('Narrador automático de Hombres Lobo')}</p>${SIM?`<p class="sub"><span class="tag">${T('Modo simulación')}</span></p>`:''}</div>
  <div class="home-lang">${langSw()}${bilSw()}</div>
  <div class="card hcard"><div class="hch"><span class="ai">${ic('users')}</span><div><h2>${T('Unirme a una sala')}</h2><p>${T('Pedile el código a quien tenga la mesa.')}</p></div></div>
  <label class="fl" for="c">${T('Código de sala')}</label><input id="c" class="codein" placeholder="${T('4 letras')}" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false">
  <label class="fl" for="n">${T('Tu nombre')}</label><input id="n" placeholder="${T('Cómo te van a llamar')}" maxlength="16" autocomplete="nickname">
  ${genSw()}<div class="err">${esc(err)}</div><button class="btn" id="jn">${T('Entrar a la sala')}</button></div>
  <div class="sep">${T('o')}</div>
  <div class="card hostcard"><div class="hch"><span class="ai">${ic('mic')}</span><div><h2>${T('Crear una mesa')}</h2><p>${T('Este dispositivo narra la partida y gestiona la sala.')}</p></div></div>
  ${SHARED_DECK?`<div class="sdeck"><p class="eyebrow">${SHARED_DECK.name?T('Mazo cargado desde el enlace: «{n}»',{n:esc(SHARED_DECK.name)}):T('Mazo cargado desde el enlace')}</p><p class="sub">${esc(presetSummary(SHARED_DECK))}</p></div>`:''}
  <button class="btn alt" id="mk">${T('Crear sala en este dispositivo')} <small>${T('(mesa)')}</small></button></div>
  <div class="center"><button type="button" class="linkb" id="gd">${ic('book')}${T('Guía y catálogo de roles')}</button></div>
  <div class="center" id="insb"></div>
  ${APPCHECK_SITE_KEY?`<p class="rcn">${T('Protegido por reCAPTCHA de Google:')} <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">${T('Privacidad')}</a> · <a href="https://policies.google.com/terms" target="_blank" rel="noopener">${T('Condiciones')}</a></p>`:''}</div>`;
  on('mk',async e=>{
    e.currentTarget.disabled=true;unlockAudio();keepAwake();
    for(let i=0;i<6&&!APP.code;i++){const c=newCode();try{await set(ref(db,`rooms/${c}`),{host:APP.me,createdAt:Date.now(),s:{phase:'lobby'}});APP.code=c}catch(err){}}
    if(!APP.code)return home(T('No se pudo crear la sala. Revisá tu conexión.'));
    APP.isHost=true;sv();listen();
    sweep();
  });
  const doJoin=async()=>{
    const btn=document.getElementById('jn'),c=document.getElementById('c').value.trim().toUpperCase(),n=document.getElementById('n').value.trim();
    if(c.length!==4||!n)return home(T('Escribí el código de 4 letras y tu nombre.'));
    btn.disabled=true;
    try{
      const s=await get(ref(db,`rooms/${c}/s`));
      if(!s.exists())return home(T('No existe esa sala.'));
      const ps=(await get(ref(db,`rooms/${c}/players`))).val()||{};
      if(!ps[APP.me]){
        if(s.val().phase!=='lobby')return home(T('Esa partida ya empezó. Solo se puede volver a entrar desde el mismo celular y navegador con el que se jugaba.'));
        if(Object.values(ps).some(p=>p.name.toLowerCase()===n.toLowerCase()))return home(T('Ese nombre ya está en la sala. Elegí otro.'));
        await set(ref(db,`rooms/${c}/players/${APP.me}`),{name:n,alive:true,ready:false,...(APP.GEN?{g:APP.GEN}:{})});
      }
      APP.code=c;sv();listen();
    }catch(err){home(T('No se pudo entrar a la sala. Revisá el código y tu conexión.'))}
  };
  on('jn',doJoin);
  on('gd',()=>guideSheet('game'));
  ['c','n'].forEach(id=>{const el=document.getElementById(id);if(el)el.onkeydown=ev=>{if(ev.key==='Enter')doJoin()}});
  if(SALA){const c=document.getElementById('c');if(c&&!c.value){c.value=SALA;document.getElementById('n').focus()}}
  refreshInstall();
}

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
let swWait=null,swReload=false,swChk=0;
function showUpdate(w){
  if(!w)return;
  swWait=w;
  const el=document.getElementById('upd');if(!el)return;
  el.innerHTML=`<span>${T('Hay una nueva versión disponible.')}</span><button type="button" class="upb" id="upGo">${T('Actualizar')}</button><button type="button" class="upx" id="upNo" aria-label="${T('Cerrar aviso')}">${ic('x')}</button>`;
  el.hidden=false;void el.offsetWidth;el.classList.add('on');
  on('upGo',()=>{swReload=true;if(swWait)swWait.postMessage({type:'SKIP_WAITING'})});
  on('upNo',()=>{el.classList.remove('on');setTimeout(()=>{el.hidden=true},300)});
}
if('serviceWorker' in navigator&&location.protocol!=='file:'){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(swReload){swReload=false;location.reload()}});
  navigator.serviceWorker.register('./sw.js').then(reg=>{
    if(reg.waiting)showUpdate(reg.waiting);
    reg.addEventListener('updatefound',()=>{
      const nw=reg.installing;if(!nw)return;
      nw.addEventListener('statechange',()=>{if(nw.state==='installed'&&navigator.serviceWorker.controller)showUpdate(nw)});
    });
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible'&&Date.now()-swChk>600000){swChk=Date.now();reg.update().catch(()=>{})}
    });
  }).catch(e=>console.warn('Service worker',e));
}

/* ---------- Pausa y redibujo ---------- */
function togglePause(){
  if(!APP.isHost||!APP.S)return;
  APP.paused=!APP.paused;
  if(APP.pauseHook){APP.pauseHook();ping();return}
  if(APP.S.phase==='day'){
    if(APP.paused){
      if(APP.dayEnd){APP.dayRem=Math.max(0,APP.dayEnd-Date.now());APP.dayEnd=null}
      if(APP.secEnd){APP.secRem=Math.max(0,APP.secEnd-Date.now());APP.secEnd=null}
      if(APP.voteEnd){APP.voteRem=Math.max(0,APP.voteEnd-Date.now());APP.voteEnd=null}
      update(ref(db,`rooms/${APP.code}/s`),{paused:true,until:null,rem:APP.dayRem,suntil:null,srem:APP.secRem,vuntil:null,vrem:APP.voteRem}).catch(()=>{});
    }else{
      if(APP.dayRem!=null){APP.dayEnd=Date.now()+APP.dayRem;APP.dayRem=null}
      if(APP.secRem!=null&&APP.VOTE&&APP.VOTE.status==='second'){APP.secEnd=Date.now()+APP.secRem;APP.secRem=null}else APP.secRem=null;
      if(APP.voteRem!=null&&APP.VOTE&&APP.VOTE.status==='voting'){APP.voteEnd=Date.now()+APP.voteRem;APP.voteRem=null}else APP.voteRem=null;
      update(ref(db,`rooms/${APP.code}/s`),{paused:null,until:APP.dayEnd||null,rem:null,suntil:APP.secEnd||null,srem:null,vuntil:APP.voteEnd||null,vrem:null}).catch(()=>{});
    }
    ping();
  }
}

/* ---------- Escala y pantalla completa (vista de proyector) ---------- */
const VSCALES=[.85,1,1.15,1.3,1.45];
let vScale=1;
try{const v=+localStorage.getItem('aw-vscale');if(VSCALES.includes(v))vScale=v}catch(e){}
function applyViewScale(){
  if(!APP.VIEW)return;
  document.body.style.setProperty('--vs',String(vScale));
  const zm=document.getElementById('zm'),zp=document.getElementById('zp');
  if(zm)zm.disabled=vScale<=VSCALES[0];
  if(zp)zp.disabled=vScale>=VSCALES[VSCALES.length-1];
}
function syncFsBtn(){
  const fs=document.getElementById('fs');if(!fs||!APP.VIEW)return;
  const full=!!document.fullscreenElement;
  fs.innerHTML=ic(full?'min':'max');
  fs.title=fs.ariaLabel=T(full?'Salir de pantalla completa':'Pantalla completa');
}
document.addEventListener('fullscreenchange',syncFsBtn);

function draw(){
  const b=document.getElementById('lv');b.hidden=!APP.code;document.getElementById('hdr').hidden=!APP.code;
  b.innerHTML=`${ic('exit')}<span>${T(APP.isHost?'Cerrar sala':'Salir')}</span>`;
  const lg=document.getElementById('lg');lg.hidden=!APP.code;lg.textContent=LANG.toUpperCase();
  setGender(APP.isHost?'':myG());
  if(!APP.code||!APP.S)return;
  const S=APP.S,PHN={lobby:T('En espera'),roles:T('Reparto'),night:T('Noche {n}',{n:S.n||1}),day:T('Día {n}',{n:S.n||1}),end:T('Final')},me0=!APP.isHost&&APP.PL[APP.me];
  document.getElementById('hm').innerHTML=`<span class="pill">${T('Sala {c}',{c:APP.code})}</span><span class="pill ac">${PHN[S.phase]||''}</span>${me0?`<span class="pill nm">${esc(me0.name)}</span>`:''}`;
  const k=S.phase+'|'+(S.n||0)+'|'+(S.key||'');
  if(k!==APP.lastK){APP.lastK=k;APP.sel=[];APP.picking=false;APP.dayPick=false;if(S.phase==='lobby'||S.phase==='roles')APP.stepSeen={}}
  document.body.dataset.ph=S.phase==='day'?'day':'night';clean();
  document.body.classList.toggle('host',APP.isHost||APP.VIEW);document.body.classList.toggle('view',APP.VIEW);
  if(APP.VIEW){
    const zm=document.getElementById('zm'),zp=document.getElementById('zp'),fs=document.getElementById('fs');
    zm.hidden=false;zm.textContent='A−';zm.title=zm.ariaLabel=T('Achicar texto');
    zp.hidden=false;zp.textContent='A+';zp.title=zp.ariaLabel=T('Agrandar texto');
    const stepV=d=>{const i=Math.min(VSCALES.length-1,Math.max(0,VSCALES.indexOf(vScale)+d));vScale=VSCALES[i];try{localStorage.setItem('aw-vscale',String(vScale))}catch(e){}applyViewScale()};
    zm.onclick=()=>stepV(-1);zp.onclick=()=>stepV(1);
    applyViewScale();
    fs.hidden=!document.fullscreenEnabled;
    if(!fs.hidden){syncFsBtn();fs.onclick=()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else document.documentElement.requestFullscreen().catch(()=>{})}}
    syncDeathsView();syncCueView();
  }
  if(APP.isHost){
    AMB.setMode(S.phase==='day'?'day':S.phase==='end'?'end':'night');
    const sb=document.getElementById('snd');sb.hidden=false;sb.innerHTML=ic(AMB.isOn()?'vol':'mute');sb.title=sb.ariaLabel=T('Sonido ambiente');
    sb.onclick=()=>{AMB.toggle();sb.innerHTML=ic(AMB.isOn()?'vol':'mute')};
    const rp=document.getElementById('rpt');rp.hidden=S.phase==='lobby';rp.innerHTML=ic('repeat');rp.title=rp.ariaLabel=T('Repetir lo último que dijo el narrador');
    rp.onclick=repeatLast;rptSync();
  }
  APP.VIEW?drawView():APP.isHost?drawHost():drawPlayer();
  syncAwake();syncAwakeUI();
}

/* ---------- Lógica del juego (solo corre en la mesa) ---------- */
async function syncSecrets(){
  const all=ls(),pk=all.filter(x=>R[x.role]?.pack).map(x=>x.id),U=APP.MEM.used||{},LA=APP.MEM.last||{},CH=arr(APP.MEM.charmed),chSet=new Set(CH),DS=arr(APP.MEM.doused),u={};
  all.forEach(x=>{
    const b=`rooms/${APP.code}/secret/${x.id}/`,isP=!!R[x.role]?.pack,kin=kinOf(all,x);
    u[b+'pack']=isP||null;
    u[b+'mates']=isP&&pk.length>1?pk.filter(i=>i!==x.id):null;
    u[b+'kin']=kin.length?kin:null;
    const lr=Object.fromEntries(Object.entries(x.links||{}).filter(([t,o])=>LINKS[t]?.showRole&&P(o)).map(([t,o])=>[t,P(o).role]));
    u[b+'linkRoles']=Object.keys(lr).length?lr:null;
    u[b+'used']=U[x.role]===true?true:null;
    u[b+'spent']=U[x.role]&&typeof U[x.role]==='object'?U[x.role]:null;
    u[b+'wolves']=R[x.role]?.seesPack?(pk.length?pk:null):null;
    u[b+'last']=LA[x.id]||LA[x.role]||null;
    u[b+'charmed']=chSet.has(x.id)||null;
    u[b+'charmedList']=x.role==='flautista'&&CH.length?CH:null;
    u[b+'dousedList']=x.role==='piromano'&&DS.length?DS:null;
  });
  await update(ref(db),u);
}

async function startGame(){
  keepAwake();
  const ids=Object.keys(APP.PL),deck=buildDeck(ids.length,CFG.wolves,spList());
  const u={[`rooms/${APP.code}/mem`]:{g:Date.now()},[`rooms/${APP.code}/chron`]:null,
    [`rooms/${APP.code}/cfg`]:{docNoRepeat:!!CFG.docNoRepeat,safeFirst:!!CFG.safeFirst,maxVotes:CFG.maxVotes||0,timer:CFG.timer?CFG.tmin:0,turn:CFG.turn||0,vtime:CFG.vtime||0,stime:CFG.stime||0,reveal:!!CFG.reveal,openVote:!!CFG.openVote,deck:deckCount(deck)}};
  APP.pre=null;APP.LOG=[];APP.PUB=[];APP.paused=false;APP.dayRem=null;APP.dayVotes=0;APP.voteEnd=null;APP.voteRem=null;APP.voteAt=0;APP.secEnd=null;APP.secRem=null;APP.secAt=0;APP.dropReq=null;
  ids.forEach((id,i)=>{
    const sec={role:deck[i]};
    if(deck[i]==='verdugo'){
      const vPool=ids.filter((o,j)=>j!==i&&R[deck[j]]?.team==='aldea');
      const pool=vPool.length?vPool:ids.filter((o,j)=>j!==i);
      if(pool.length)sec.links={target:pick(pool)};
    }
    u[`rooms/${APP.code}/secret/${id}`]=sec;
  });
  await update(ref(db),u);
  await syncSecrets();
  APP.LOGH=mk('h',{p:'deal'});
  ls().forEach(x=>log(mk('deal',{n:x.name,g:x.g,r:x.role})));
  await put('s',{phase:'roles'});AMB.fx('reparto');
  await until(()=>ls().every(p=>p.ready));
  await loop(1,null);
}

async function loop(N,msg){
  let last='';
  while(true){
    if(!msg){msg=await night(N);if(winner()){last=msg;break}}
    last=await day(msg,N);
    if(winner())break;
    N++;msg=null;last='';
  }
  const w=winner();
  APP.LOGH=mk('h',{p:'end'});log(mk('win',{w}));
  await update(ref(db),{[`rooms/${APP.code}/reveal`]:Object.fromEntries(ls().map(x=>[x.id,x.role])),[`rooms/${APP.code}/chron`]:APP.LOG});
  await put('s',{phase:'end',winner:w,msg:last||''});
  const p0=APP.pre;APP.pre=null;
  AMB.fx(w==='aldea'?'victoria-aldea':w==='lobos'?'victoria-lobos':'victoria-otros');await nap(1500);
  const wl=lines().win[w];
  await say([p0||'',wl?pick(wl):winText(w)]);
}

async function resumeHost(){
  await until(()=>APP.S&&Object.keys(APP.PL).length&&APP.memLoaded&&APP.secLoaded&&APP.cfgLoaded);
  await sleep(800);
  const u={};
  if(APP.S&&APP.S.dth)u[`rooms/${APP.code}/s/dth`]=null;
  if(APP.S&&APP.S.cue)u[`rooms/${APP.code}/s/cue`]=null;
  ls().forEach(x=>{
    if(x.shoot||x.shootT){u[`rooms/${APP.code}/players/${x.id}/shoot`]=null;u[`rooms/${APP.code}/players/${x.id}/shootT`]=null}
    if(x.info)u[`rooms/${APP.code}/secret/${x.id}/info`]=null;
    if(x.victim)u[`rooms/${APP.code}/secret/${x.id}/victim`]=null;
  });
  if(Object.keys(u).length)await update(ref(db),u);
  APP.susTxt=APP.S.sus||'';APP.LOG=arr(APP.MEM.log);APP.PUB=arr(APP.MEM.pub);
  APP.paused=false;APP.dayRem=null;APP.voteEnd=null;APP.voteRem=null;APP.voteAt=0;APP.dropReq=null;
  const p=APP.S.phase,n=APP.S.n||1;
  if(p==='roles'){await until(()=>ls().every(x=>x.ready));loop(1,null)}
  else if(p==='night'){const rs=!!(APP.MEM.night&&APP.MEM.night.resolved);loop(n,rs?mk('dawn1'):null)}
  else if(p==='day')loop(n,APP.S.msg);
}

async function kill(list,ann){
  const all=[];let conv=false,rest=[],dead=[];
  await deathChain(ls(),list,{
    die:async(p,e)=>{
      const id=p.id;
      await put(`players/${id}/alive`,false);
      if(e.cause==='lynch')await put(`players/${id}/lynched`,true);
      const w=e.why||(e.cause==='shot'?n=>mk('shot',{n,s:APP.PL[e.by]?.name}):n=>mk('ldeath',{l:e.link,n}));
      const tx=[w(p.name,p.g)];
      if(APP.CFGR.reveal){await put(`players/${id}/shown`,p.role);tx.push(mk('was',{r:p.role,g:p.g}))}
      all.push(...tx);rest.push(...tx);dead.push({name:p.name,text:tx});log(APP.CFGR.reveal?tx:[...tx,mk('wasp',{r:p.role,g:p.g})]);
    },
    convert:async(id,r,type)=>{
      conv=true;
      await update(ref(db),{[`rooms/${APP.code}/secret/${id}/role`]:r,[`rooms/${APP.code}/secret/${id}/links/${type}`]:null,[`rooms/${APP.code}/secret/${id}/linksAt/${type}`]:null});
      log(mk('lconv',{n:APP.PL[id]?.name,g:APP.PL[id]?.g,r,l:type}));
      await put(`secret/${id}/note`,[mk('lconvnote',{r,g:APP.PL[id]?.g,l:type}),R[r].pack?mk('packnext'):null].filter(Boolean));
    },
    shoot:async h=>{
      if(ann&&rest.length){await ann(rest,dead);rest=[];dead=[]}
      const t=await hunt(h);
      if(t){AMB.fx('disparo');log(mk('shotlog',{n:h.name,t:APP.PL[t]?.name}))}
      else log(mk('noshot',{n:h.name}));
      return t;
    },
    frenzy:async()=>{
      await put('mem/frenzy',true);
      log(mk('frenzy'));
    }
  });
  if(conv)await syncSecrets();
  return {all,rest,dead};
}

async function waitTurn(lim,doneFn){
  APP.skip=false;let rem=lim?lim*1000:0,end=rem?Date.now()+rem:0,to=false,tt=0;
  const arm=()=>{clearTimeout(tt);if(rem>0&&!APP.paused){end=Date.now()+rem;tt=setTimeout(()=>{to=true;ping()},rem)}};
  arm();
  APP.pauseHook=()=>{
    if(APP.paused){clearTimeout(tt);if(lim)rem=Math.max(1000,end-Date.now());update(ref(db,`rooms/${APP.code}/s`),{paused:true,...(lim?{tl:null}:{})}).catch(()=>{})}
    else{const sec=lim?Math.ceil(rem/1000):null;if(lim&&APP.S?.key)APP.stepSeen[APP.S.key]=Date.now();update(ref(db,`rooms/${APP.code}/s`),{paused:null,...(lim?{tl:sec}:{})}).catch(()=>{});arm()}
  };
  await until(()=>APP.skip||(!APP.paused&&(to||doneFn())));
  APP.pauseHook=null;APP.paused=false;clearTimeout(tt);APP.skip=false;
}

async function hunt(p){
  const S=APP.S,id=p.id,lim=turnLimit(),m=mk('hunt',{r:p.role,n:p.name,g:p.g,s:lim||0}),base={phase:S.phase,n:S.n,hunt:true,msg:m,sus:S.sus||null,until:S.until||null,res:S.res||null,pub:APP.PUB.length?APP.PUB:null};
  await put('s',base);
  await say(m);
  await put('s',{...base,key:'hunt'+id+(S.n||0),tl:lim||null});
  await put(`players/${id}/shootT`,null);
  await put(`players/${id}/shoot`,true);
  await waitTurn(lim,()=>!!APP.PL[id]?.shootT);
  const t=APP.PL[id]?.shootT||null;
  await put(`players/${id}/shoot`,null);await put(`players/${id}/shootT`,null);
  return t&&APP.PL[t]?.alive?t:null;
}

async function setRole(id,role,note){
  await put(`secret/${id}/role`,role);
  if(role==='verdugo'&&!(APP.SEC[id]?.links?.target)){
    const vPool=alive().filter(x=>x.id!==id&&R[x.role]?.team==='aldea');
    const pool=vPool.length?vPool:alive().filter(x=>x.id!==id);
    if(pool.length)await put(`secret/${id}/links/target`,pick(pool).id);
  }
  await syncSecrets();
  await put(`secret/${id}/note`,[note,R[role]?.pack?mk('mates',{t:packNames(id)}):null].filter(Boolean));
}

async function runStep(N,k,q,frenzy=false){
  const r=R[k].night,key=N+k,grp=!!r.group,used=APP.MEM.used||{},dbl=!!(frenzy&&k==='lobo');
  const effCfg=role=>{const c=stepCfg(role,k);return c&&dbl?{...c,pick:2}:c};
  const live=alive().filter(p=>{const c=effCfg(p.role);return c&&!(c.once&&used[p.role]===true)&&!exhausted(c,used[p.role])});
  if(r.effect==='witch'||r.effect==='bite'){
    const vic=q.filter(e=>e.type==='kill'&&R[e.by]?.pack).map(e=>e.t)[0]||null;
    for(const w of live)await put(`secret/${w.id}/victim`,vic);
  }
  const open=mk('open',{r:k}),close=mk('close',{r:k});
  const lim=live.length?turnLimit():0;let notice=null;
  await put('s',{phase:'night',n:N,msg:open});
  if(R[k].pack){AMB.howl();await nap(1400)}
  const rl=RT(k).night.lines;
  await say([rl&&rl.length?pick(rl):'',open]);
  await put('s',{phase:'night',n:N,step:k,key,msg:open,tl:lim||null,frenzy:dbl||null});
  if(live.length){
    let tm=0,packTo=false;
    const A0=alive(),okAct=p=>{const a=APP.ACT[p.id];return !!a&&a.key===key&&validChoice(effCfg(p.role),a.t,p.id,A0,ctxOf(p),{victim:(APP.SEC[p.id]||{}).victim,spent:used[p.role]})};
    const voted=()=>live.every(okAct);
    const cur=()=>live.filter(okAct).map(p=>APP.ACT[p.id].t);
    if(grp&&live.length>1){
      await waitTurn(lim,()=>{if(packTo||(voted()&&unanimous(cur())))return true;if(voted()&&!tm)tm=setTimeout(()=>{packTo=true;ping()},APP.FAST?2500:25000);return false});
    }else await waitTurn(lim,voted);
    clearTimeout(tm);
    const acted=live.filter(okAct);
    if(!acted.length)log(mk('noact',{r:k}));
    const infos=[],usedOnce=new Set(),spentLocal={};
    for(const unit of grp?(acted.length?[acted]:[]):acted.map(a=>[a])){
      const ids=unit.map(x=>x.id),eff=r.effect;
      const t=grp?tally(unit.map(x=>APP.ACT[x.id].t)):APP.ACT[ids[0]].t;
      if(isBlocked(q,ids)){
        log(mk('blocked',{r:k}));
        if(eff==='inspect'||eff==='compare')infos.push([ids[0],mk('blind')]);
        continue;
      }
      if(t==='none'||(r.pick===2&&eff!=='charm'&&!dbl&&!Array.isArray(t))){log(mk('idle',{r:k}));continue}
      if(r.once){if(usedOnce.has(k)){log(mk('idle',{r:k}));continue}usedOnce.add(k);q.push({type:'used',by:k})}
      if(eff==='link'){
        const L=LINKS[r.link],[a,b]=Array.isArray(t)?t:[ids[0],t],u={};
        u[`rooms/${APP.code}/secret/${a}/links/${r.link}`]=b;u[`rooms/${APP.code}/secret/${a}/linksAt/${r.link}`]=N;
        if(L.mutual){u[`rooms/${APP.code}/secret/${b}/links/${r.link}`]=a;u[`rooms/${APP.code}/secret/${b}/linksAt/${r.link}`]=N}
        log(mk('chron',{r:k,t:nmA(t)}));
        await update(ref(db),u);await syncSecrets();
        if(L.notice)notice=mk('notice',{l:r.link});
      }else if(eff==='inspect'){
        const tp=P(t);
        if(tp){const sn=seen(tp),txt=r.reveal==='team'?mk('inspT',{n:tp.name,g:tp.g,t:sn.team}):mk('insp',{n:tp.name,g:tp.g,r:sn.role});log([mk('chron',{r:k,t:[tp.name]}),mk('result'),txt]);infos.push([ids[0],txt])}
      }else if(eff==='compare'){
        const [a,b]=t.map(P);
        if(a&&b){const txt=mk('cmp',{a:a.name,b:b.name,same:seen(a).team===seen(b).team});log([mk('chron',{r:k,t:nmA(t)}),mk('result'),txt]);infos.push([ids[0],txt])}
      }else if(eff==='choose'){
        const op=(r.options||[]).find(o=>o.id===t);
        if(op){log(mk('chron',{r:k,o:op.id}));await setRole(ids[0],op.role,mk('chose',{by:k,o:op.id,g:APP.PL[ids[0]]?.g,r:op.role}))}
      }else if(eff==='copy'){
        const tp=P(t);
        if(tp){log([mk('chron',{r:k,t:[tp.name]}),mk('nowis',{r:tp.role,g:APP.PL[ids[0]]?.g})]);await setRole(ids[0],tp.role,mk('copied',{n:tp.name,g:APP.PL[ids[0]]?.g,r:tp.role}))}
      }else if(eff==='witch'){
        const rk=unit[0].role,loc=spentLocal[rk]||(spentLocal[rk]={}),sp={...((APP.MEM.used||{})[rk]||{}),...loc},vic=(APP.SEC[ids[0]]||{}).victim;
        if(t==='heal'){
          if(vic&&!sp.heal){loc.heal=true;log(mk('wheal',{t:nmA(vic)}));q.push({type:'protect',t:vic,prio:10,by:k,who:ids},{type:'used',by:k,charge:'heal'})}
        }else if(!sp.kill){loc.kill=true;log(mk('wkill',{t:nmA(t)}));q.push({type:'kill',t,prio:r.prio||35,by:k,who:ids},{type:'used',by:k,charge:'kill'})}
      }else if(eff==='bite'){
        const vic=(APP.SEC[ids[0]]||{}).victim;
        if(t==='bite'&&vic){log(mk('abite',{t:nmA(vic)}));q.push({type:'bite',t:vic,prio:r.prio||29,by:k,who:ids})}
      }else if(eff==='pyro'){
        if(t==='ignite'){
          const dl=arr(APP.MEM.doused).filter(id=>APP.PL[id]?.alive);
          if(dl.length){log(mk('pignite',{t:dl.map(id=>APP.PL[id].name)}));q.push({type:'ignite',t:dl,prio:r.prio||33,by:k,who:ids})}
        }else{log(mk('pdouse',{t:nmA(t)}));q.push({type:'douse',t,prio:22,by:k,who:ids})}
      }else if(eff==='kill'&&Array.isArray(t)){
        log(mk('chron',{r:k,t:nmA(t)}));
        t.forEach(id=>q.push({type:'kill',t:id,prio:r.prio||0,by:k,who:ids}));
      }else{log(mk('chron',{r:k,t:nmA(t)}));q.push({type:eff,t,prio:r.prio||0,by:k,who:ids})}
    }
    if(infos.length){
      for(const [id,txt] of infos)await put(`secret/${id}/info`,txt);
      await nap(6000);
      for(const [id] of infos)await put(`secret/${id}/info`,null);
    }
  }else await nap(3000+Math.random()*2500);
  if(r.effect==='witch'||r.effect==='bite')for(const w of live)await put(`secret/${w.id}/victim`,null);
  await put('s',{phase:'night',n:N,msg:close});await say(close);
  if(notice){await put('s',{phase:'night',n:N,msg:notice});await say(notice)}
  await nap(900);
}

async function night(N){
  const sv0=APP.MEM.night&&APP.MEM.night.N===N?APP.MEM.night:null;
  const q=sv0?arr(sv0.q):[],done=new Set(sv0?arr(sv0.done):[]);
  const frenzy=sv0?!!sv0.frenzy:!!APP.MEM.frenzy;
  const ck=()=>put('mem/night',{N,q,done:[...done],frenzy:frenzy||null});
  APP.LOGH=mk('h',{p:'night',n:N});
  if(!sv0){
    const cu={};
    if(frenzy)cu[`rooms/${APP.code}/mem/frenzy`]=null;
    const prevSil=arr(APP.MEM.silenced);
    if(prevSil.length){
      cu[`rooms/${APP.code}/mem/silenced`]=null;
      prevSil.forEach(id=>{if(APP.PL[id]&&!APP.PL[id].spared)cu[`rooms/${APP.code}/players/${id}/novote`]=null});
    }
    Object.keys(APP.PL).forEach(id=>{if(APP.PL[id]?.ready)cu[`rooms/${APP.code}/players/${id}/ready`]=false});
    if(Object.keys(cu).length)await update(ref(db),cu);
    await put('pack',null);await ck();
    const nl=mk('line',{g:'night',i:pickI(lines().night)});AMB.fx('anochecer');
    await put('s',{phase:'night',n:N,msg:nl});await showCue('night',N);await say(nl);await nap(800);
  }else{
    const m=mk('resume');
    await put('s',{phase:'night',n:N,msg:m});await say(m);await nap(800);
  }
  for(const k of nightSteps(new Set(ls().map(p=>p.role)),N,{safeFirst:!!APP.CFGR.safeFirst})){
    if(done.has(k))continue;
    await runStep(N,k,q,frenzy);
    done.add(k);await ck();
  }
  await put('s',{phase:'night',n:N,msg:mk('dawn0')});AMB.fx('amanecer');await showCue('day',N);await say(pick(lines().dawn));
  const re=new RegExp('^'+N+'[a-z]'),cnt={};
  Object.values(APP.SUS).forEach(m=>Object.entries(m||{}).forEach(([k,t])=>{if(re.test(k)&&APP.PL[t])cnt[t]=(cnt[t]||0)+1}));
  APP.susTxt=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([id,c])=>`${APP.PL[id].name} (${c})`).join(', ');
  await put('sus',null);
  const roles=Object.fromEntries(alive().map(p=>[p.id,p.role])),s=resolveNight(q,roles,APP.MEM.hits||{});
  const lastMap={};q.filter(e=>e.by&&typeof e.t==='string').forEach(e=>(e.who||[]).forEach(id=>{lastMap[id]=e.t}));
  const allCharmed=[...new Set([...arr(APP.MEM.charmed),...s.charmed])];
  const deadIds=new Set(s.dead.map(d=>d.id));
  const allDoused=(s.ignited?s.doused:[...new Set([...arr(APP.MEM.doused),...s.doused])]).filter(id=>APP.PL[id]?.alive&&!deadIds.has(id));
  const u={[`rooms/${APP.code}/mem/last`]:lastMap,[`rooms/${APP.code}/mem/hits`]:s.hits,[`rooms/${APP.code}/mem/silenced`]:s.silenced.length?s.silenced:null,[`rooms/${APP.code}/mem/charmed`]:allCharmed.length?allCharmed:null,[`rooms/${APP.code}/mem/doused`]:allDoused.length?allDoused:null};
  s.silenced.forEach(id=>{if(APP.PL[id])u[`rooms/${APP.code}/players/${id}/novote`]=true});
  q.filter(e=>R[e.by]?.night?.once&&!e.charge).forEach(e=>u[`rooms/${APP.code}/mem/used/${e.by}`]=true);
  q.filter(e=>e.type==='used'&&e.charge).forEach(e=>u[`rooms/${APP.code}/mem/used/${e.by}/${e.charge}`]=true);
  Object.entries(s.roles).forEach(([id,r])=>{if(roles[id]!==r)u[`rooms/${APP.code}/secret/${id}/role`]=r});
  await update(ref(db),u);
  await syncSecrets();
  for(const [a,b] of s.swaps){
    log(mk('swapped',{a:APP.PL[a].name,b:APP.PL[b].name}));
    for(const id of [a,b]){const r=P(id).role;await put(`secret/${id}/note`,[mk('swapnote',{r,g:APP.PL[id]?.g}),R[r].pack?mk('mates',{t:packNames(id)}):null].filter(Boolean))}
  }
  for(const id of s.converted){
    const r=s.roles[id];log(mk('converted',{n:APP.PL[id].name,g:APP.PL[id].g,r}));
    await put(`secret/${id}/note`,[mk('convnote',{r,g:APP.PL[id]?.g}),...(R[r].pack?[mk('convpack'),mk('mates',{t:packNames(id)})]:[])]);
  }
  for(const [t,g] of s.guarded)log(mk('guarded',{g:APP.PL[g].name,n:APP.PL[t].name}));
  s.saved.filter(id=>!s.guarded.some(([t])=>t===id)).forEach(id=>log(mk('protected',{n:APP.PL[id].name})));
  for(const id of s.immune)log(mk('immune',{n:APP.PL[id].name,g:APP.PL[id].g}));
  for(const id of s.resisted){log(mk('resisted',{n:APP.PL[id].name}));await put(`secret/${id}/note`,mk('resnote'))}
  for(const id of s.silenced){log(mk('silenced',{n:APP.PL[id].name,g:APP.PL[id].g}));if(!s.swaps.some(p=>p.includes(id))&&!s.converted.includes(id))await put(`secret/${id}/note`,mk('silnote'))}
  if(s.charmed.length){
    log(mk('charmed',{t:s.charmed.map(id=>APP.PL[id].name)}));
    for(const id of s.charmed)if(!s.swaps.some(p=>p.includes(id))&&!s.converted.includes(id)&&!s.silenced.includes(id))await put(`secret/${id}/note`,mk('charmnote'));
  }
  let first=true;
  const ann=async(tx,d)=>{await showDeaths(d,[first?pick(lines().dead):'',...tx],!first);first=false};
  const k=await kill(s.dead.map(d=>({id:d.id,why:(n,g)=>mk('kill',{by:d.by,n,g}),cause:'night'})),ann);
  if(k.rest.length)await ann(k.rest,k.dead);
  pubLog(k.all.length?k.all:mk('nodeath'));
  await put('mem/night/resolved',true);
  APP.pre=k.all.length?'':pick(lines().none);
  return k.all.length?k.all:mk('nodeath');
}

const dayOk=p=>{const dc=R[p.role]?.day,t=APP.DACT[p.id];return !!dc&&typeof t==='string'&&!(dc.once&&(APP.MEM.used||{})[p.role]===true)&&dc.targets(p.id,alive(),ctxOf(p)).some(x=>x.id===t)};
const dayReq=()=>ls().find(p=>APP.DACT[p.id]&&p.alive&&dayOk(p));
const staleDact=()=>Object.keys(APP.DACT).filter(id=>APP.DACT[id]&&(!P(id)?.alive||!dayOk(P(id))));
const voteDone=()=>{const v=alive().filter(p=>p.online!==false&&!p.novote);return v.length>0&&v.every(p=>(APP.VOTE.votes||{})[p.id]!==undefined)};

async function day(msg,N){
  APP.LOGH=mk('h',{p:'day',n:N});
  await put('mem/night',null);
  APP.dayVotes=APP.MEM.dayVotes&&APP.MEM.dayVotes.n===N?APP.MEM.dayVotes.c:0;
  if(!APP.dayVotes&&APP.MEM.dayVotes)await put('mem/dayVotes',null);
  APP.dayEnd=APP.S&&APP.S.phase==='day'&&APP.S.n===N&&APP.S.until?APP.S.until:APP.CFGR.timer?Date.now()+APP.CFGR.timer*60000:null;
  APP.dayRem=null;APP.voteEnd=null;APP.voteRem=null;APP.voteAt=0;APP.secEnd=null;APP.secRem=null;APP.secAt=0;APP.paused=false;
  const dayS=(m0,res=null)=>({phase:'day',msg:m0,n:N,sus:APP.susTxt||null,until:APP.paused?null:(APP.dayEnd||null),rem:APP.paused?APP.dayRem:null,suntil:APP.paused?null:(APP.secEnd||null),srem:APP.paused?APP.secRem:null,vuntil:APP.paused?null:(APP.voteEnd||null),vrem:APP.paused?APP.voteRem:null,vleft:APP.CFGR.maxVotes?Math.max(0,APP.CFGR.maxVotes-APP.dayVotes):null,paused:APP.paused||null,res,pub:APP.PUB.length?APP.PUB:null});
  await put('s',dayS(msg,null));
  const sp=APP.pre===null?msg:APP.pre;APP.pre=null;
  if(winner()){APP.pre=sp;return msg}
  say([sp||'',pick(lines().debate)]);
  const annDay=(extra,res)=>{const f=async tx=>{const t=f.said?tx:[...tx,...extra];f.said=true;await put('s',dayS(t,res));await say(t)};f.said=false;return f};
  while(true){
    await until(()=>APP.goSleep||APP.dropReq||dayReq()||staleDact().length||(!APP.paused&&APP.VOTE&&APP.VOTE.status==='voting'&&(APP.closeV||voteDone())));
    if(APP.goSleep){APP.goSleep=false;APP.paused=false;APP.dayRem=null;APP.voteEnd=null;APP.voteRem=null;APP.voteAt=0;APP.secEnd=null;APP.secRem=null;APP.secAt=0;return ''}
    const stD=staleDact();
    if(!APP.dropReq&&!dayReq()&&stD.length){for(const id of stD)await put(`dact/${id}`,null);continue}
    let m,sp,res=null;
    if(APP.dropReq){
      const id=APP.dropReq;APP.dropReq=null;
      if(!APP.PL[id]||!APP.PL[id].alive)continue;
      const an=annDay([],null);
      const k=await kill([{id,why:(n,g)=>mk('dropped',{n,g}),cause:'drop'}],an);
      m=k.all.length?k.all:mk('nothing');sp=k.all.length?k.rest:m;
      pubLog(m);
    }else{
      const dp=dayReq();
      if(dp){
        const id=dp.id,tg=APP.DACT[id],dc=R[dp.role].day;
        await put(`dact/${id}`,null);
        if(dc.once)await put(`mem/used/${dp.role}`,true);
        await syncSecrets();
        log(mk('dchron',{r:dp.role,t:[APP.PL[tg]?.name||'?']}));
        const fx=DAYFX[dc.effect](P(id),P(tg)),an=annDay([],null);
        const k=fx.dies?await kill([{id:fx.dies,why:n=>mk('dayfx',{e:dc.effect,s:fx.dies===tg?1:0,n}),cause:'dayfx'}],an):{all:[],rest:[]};
        m=k.all.length?k.all:mk('nothing');sp=k.all.length?k.rest:m;
        pubLog(m);
      }else{
        APP.closeV=false;APP.voteEnd=null;APP.voteRem=null;APP.voteAt=0;
        APP.dayVotes++;if(APP.CFGR.maxVotes)await put('mem/dayVotes',{n:N,c:APP.dayVotes});
        const v=APP.VOTE,A=alive(),vr=voteResult(v.votes,A),tn=APP.PL[v.target]?.name||'?',tg=APP.PL[v.target]?.g;
        APP.VOTE=APP.VRAW=null;await put('vote',null);await put('ballots',null);
        AMB.fx(vr.out?'eliminado':'salvado');
        log(mk('votelog',{t:tn,g:tg,y:vr.yes,no:vr.no,m:vr.miss,out:vr.out}));
        res={t:tn,...(tg?{g:tg}:{}),...vr,at:Date.now()};
        if(APP.CFGR.openVote){const vs=v.votes||{},by=x=>A.filter(p=>vs[p.id]===x).map(p=>p.name);res.yn=by(1);res.nn=by(0)}
        const tally=mk('tally',{y:vr.yes,no:vr.no,m:vr.miss}),an=annDay([tally],res);
        let o;
        if(!vr.out)o=[mk('saved',{n:tn})];
        else{
          const tp=P(v.target),lo=tp?lynchOutcome(tp):{dies:true};
          if(lo.dies){const k=await kill([{id:v.target,why:(n,g)=>mk('lynched',{n,g}),cause:'lynch'}],an);o=k.all;if(an.said)sp=k.rest}
          else{
            const w={[`rooms/${APP.code}/players/${v.target}/spared`]:true};
            if(lo.reveal)w[`rooms/${APP.code}/players/${v.target}/shown`]=tp.role;
            if(lo.noVote)w[`rooms/${APP.code}/players/${v.target}/novote`]=true;
            await update(ref(db),w);
            const tx=[mk('spare',{r:tp.role,n:tn,g:tg}),lo.reveal?mk('was',{r:tp.role,g:tg}):null].filter(Boolean);
            log(tx);o=tx;
          }
        }
        m=[...o,tally];
        pubLog(m);
        if(sp===undefined)sp=m;
      }
    }
    if(APP.VOTE&&((APP.PL[APP.VOTE.target]&&!APP.PL[APP.VOTE.target].alive)||(APP.VOTE.status==='second'&&APP.PL[APP.VOTE.opener]&&!APP.PL[APP.VOTE.opener].alive))){APP.VOTE=APP.VRAW=null;APP.voteEnd=null;APP.voteRem=null;APP.voteAt=0;APP.secEnd=null;APP.secRem=null;APP.secAt=0;await put('vote',null);await put('ballots',null)}
    await put('s',dayS(m,res));
    const hasSp=(Array.isArray(sp)?sp:[sp]).length>0;
    if(winner()){APP.pre=hasSp?sp:'';return m}
    if(hasSp)say(sp);
  }
}

async function rematch(){
  const u={},b=`rooms/${APP.code}/`,now=Date.now();
  ['secret','act','dact','sus','pack','vote','ballots','reveal','chron','mem','cfg'].forEach(k=>u[b+k]=null);
  Object.keys(APP.PL).forEach(id=>{const pp=b+`players/${id}/`;u[pp+'alive']=true;u[pp+'ready']=false;u[pp+'shoot']=null;u[pp+'shootT']=null;u[pp+'shown']=null;u[pp+'spared']=null;u[pp+'novote']=null;u[pp+'lynched']=null});
  u[b+'createdAt']=now;u[b+'s']={phase:'lobby'};
  APP.skip=false;APP.goSleep=false;APP.closeV=false;APP.dropReq=null;APP.paused=false;APP.pauseHook=null;
  APP.lv='';APP.susTxt='';APP.pre=null;APP.dayEnd=null;APP.dayRem=null;APP.dayVotes=0;APP.voteEnd=null;APP.voteRem=null;APP.voteAt=0;APP.secEnd=null;APP.secRem=null;APP.secAt=0;
  APP.timerSaid=0;APP.tickSaid=0;APP.timerDrawn=null;APP.stepSeen={};APP.LOG=[];APP.PUB=[];clearBots();
  await update(ref(db),u);
}

/* ---------- Limpieza de salas abandonadas ---------- */
const MINE='aw-mis-salas';
const mine=()=>{try{const a=JSON.parse(localStorage.getItem(MINE)||'[]');return Array.isArray(a)?a.filter(c=>typeof c==='string'&&/^[A-Z]{4}$/.test(c)):[]}catch(e){return []}};
async function sweep(){
  const keep=[];
  for(const c of mine()){
    if(c===APP.code)continue;
    try{
      const t=(await get(ref(db,`rooms/${c}/createdAt`))).val();
      if(typeof t!=='number')continue;
      if(Date.now()-t<OLD){keep.push(c);continue}
      await set(ref(db,`rooms/${c}`),null);
    }catch(e){}
  }
  try{localStorage.setItem(MINE,JSON.stringify([...keep,APP.code].slice(-20)))}catch(e){}
}

/* ---------- Eventos globales ---------- */
document.getElementById('lv').onclick=()=>{if(confirm(T(APP.isHost?'¿Cerrar la sala para todos los jugadores?':'¿Salir de la sala?')))leave()};
document.getElementById('lg').onclick=()=>switchLang(LANG==='es'?'en':'es');
document.addEventListener('click',e=>{
  const g=e.target.closest('button[data-g]');if(g){e.preventDefault();pickGender(g.dataset.g);return}
  if(e.target.closest('[data-gq]')){e.preventDefault();genderSheet();return}
  const b=e.target.closest('[data-lang]');if(b){e.preventDefault();switchLang(b.dataset.lang)}
});
document.addEventListener('change',e=>{
  if(!e.target.matches('[data-bil]'))return;
  APP.BIL=e.target.checked;try{localStorage.setItem('aw-bil',APP.BIL?'1':'0')}catch(err){}
  if(APP.code&&APP.S)draw();
});

function switchLang(l){
  if(l===LANG)return;
  setLang(l);loadV();staticText();
  if(!APP.code){
    const c=document.getElementById('c')?.value||'',n=document.getElementById('n')?.value||'';
    home();const a=document.getElementById('c'),b=document.getElementById('n');if(a)a.value=c;if(b)b.value=n;return;
  }
  if(!APP.S)return;
  $.innerHTML='';draw();
}

async function leave(msg,closed){
  releaseAwake();
  if(APP.VIEW){try{if(msg)sessionStorage.setItem('aw-msg',msg)}catch(e){}location.href=location.pathname;return}
  const c=APP.code,m=APP.me,h=APP.isHost,ph=APP.S&&APP.S.phase;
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

/* Registro de ganchos compartidos y arranque. */
Object.assign(hooks,{draw,leave,startGame,rematch,togglePause,botTick});

async function boot(){
  staticText();
  $.innerHTML=`<div class="hero"><h1>Auto-Werewolf</h1><p class="sub">${T('Conectando…')}</p></div>`;
  try{
    if(TEST)await setPersistence(auth,browserSessionPersistence);
    await Promise.race([signInAnonymously(auth),sleep(10000).then(()=>{throw new Error('timeout')})]);
    APP.me=auth.currentUser.uid;
  }catch(e){
    console.error(e);
    $.innerHTML=`<div class="hero"><h1>Auto-Werewolf</h1><p class="err">${T('No se pudo conectar con el servidor. Revisá tu conexión e intentá de nuevo.')}</p></div><button class="btn" id="rt">${T('Reintentar')}</button>`;
    on('rt',()=>location.reload());return;
  }
  if(VER){
    const s=await get(ref(db,`rooms/${VER}/s`)).catch(()=>null);
    if(s&&s.exists()){APP.code=VER;APP.VIEW=true;listen();return}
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
      const x=await Promise.race([Promise.all([get(ref(db,`rooms/${s0.code}/s`)),get(ref(db,s0.isHost?`rooms/${s0.code}/host`:`rooms/${s0.code}/players/${APP.me}`))]),sleep(7000).then(()=>null)]);
      if(x){const [s,w]=x;ok=s.exists()&&(s0.isHost?w.val()===APP.me:w.exists())}
    }catch(e){}
    if(!go)return;
    if(ok){
      APP.code=s0.code;APP.isHost=s0.isHost;
      if(APP.isHost){
        $.innerHTML=`${phase('vol',T('Sala {c}',{c:APP.code}),`<p class="sub">${T('La sala sigue abierta. Tocá el botón para retomar la narración.')}</p>`)}<button class="btn" id="rs">${T('Reanudar narración')}</button><button class="btn alt" id="rx">${T('Cerrar la sala')}</button>`;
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
