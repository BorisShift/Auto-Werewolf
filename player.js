/* ============================================================
   Pantalla del jugador (celular).
   ============================================================ */
import {db,ref,set} from "./firebase.js";
import {R,LINKS,stepCfg} from "./engine.js";
import {T,RT,rn,M,G,linkName,winText} from "./i18n.js";
import {APP,$,esc,on,voteTx,P,ls,alive,nm,ctxOf,exhausted,shownName,emb,stepTxt,myG,canVibrate,hooks} from "./state.js";
import {ic,av,phase,chip,langSw,bilSw,genSw,msgP,trS,rolesTable,endMsg,openCard,voteBars,liveVotes,turnBar,deckView,fallen,pubView,phrasesView,pauseBanner,chronView,vSay,tickTimer,renameSheet,bindInfo,downloadChron,dlBtn} from "./ui.js";

export function drawPlayer(){
  const S=APP.S,PL=APP.PL,VOTE=APP.VOTE,me=APP.me,code=APP.code;
  const p=P(me);
  if(!p){if(APP.plLoaded&&S.phase==='lobby')hooks.leave(T('La mesa te sacó de la sala.'),true);return}
  const A=alive(),ph=S.phase,rl=RT(p.role)||{n:'',desc:''};
  const deckBtn=APP.CFGR.deck?`<div class="center"><button class="linkb" id="dk">${ic('cards')}${T(APP.showDeck?'Ocultar roles en juego':'Ver roles en juego')}</button></div>${APP.showDeck?deckView():''}`:'';
  const show=h=>{$.innerHTML=h;on('nt',()=>set(ref(db,`rooms/${code}/secret/${me}/note`),null));on('oc',()=>openCard(true));on('cc',()=>openCard(false));on('dk',()=>{APP.showDeck=!APP.showDeck;hooks.draw()});bindInfo()};
  /* Un vínculo recién creado no se muestra hasta el amanecer: así nadie tiene que abrir los ojos de noche. */
  const fresh=t=>S.phase==='night'&&(p.linksAt||{})[t]===S.n;
  const linkCard=()=>Object.entries(p.links||{}).filter(([t,o])=>LINKS[t]&&PL[o]&&!fresh(t)).map(([t,o])=>{const L=LINKS[t],r=(p.linkRoles||{})[t];return `<div class="note">${t==='love'?T(G('Cupido te flechó: estás enamorado de <b>{n}</b>.','Cupido te flechó: estás enamorada de <b>{n}</b>.'),{n:nm(o)}):T('Tu {l} es <b>{n}</b>.',{l:esc(linkName(t)),n:nm(o)})}${L.showRole&&R[r]?' '+T('Su rol: <b>{r}</b>.',{r:esc(rn(r,PL[o]?.g))}):''}</div>`}).join('');
  const lovCard=linkCard();
  const kin=(p.kin||[]).map(id=>PL[id]?.name).filter(Boolean);
  const wolvesKnown=(p.wolves||[]).map(id=>PL[id]?.name).filter(Boolean);
  const mates=rl.pack?(p.mates||[]).map(id=>PL[id]?.name).filter(Boolean):[];
  const charmedNames=p.role==='flautista'?(p.charmedList||[]).filter(id=>PL[id]?.alive).map(id=>PL[id].name):[];
  const dousedNames=p.role==='piromano'?(p.dousedList||[]).filter(id=>PL[id]?.alive).map(id=>PL[id].name):[];
  /* Aviso visual en el dorso de la carta cuando hay una novedad sin leer durante el día. */
  const hasNotice=ph==='day'&&!!p.note;
  const backIn=`<b class="mk">AW</b><span>${T('Mi carta')}</span>${hasNotice?`<span class="cbadge">${T('Novedad en tu carta')}</span>`:''}<small>${T('Tocala para verla. Se oculta sola.')}</small>`;
  const backFace=b=>b?`<button class="cardbtn${hasNotice?' alert':''}" id="oc">${backIn}</button>`:`<div class="cardbtn face fr${hasNotice?' alert':''}">${backIn}</div>`;
  const facts=[mates.length?`<p>${T('Tus compañeros: <b>{n}</b>',{n:esc(mates.join(', '))})}</p>`:'',kin.length?`<p>${T('Comparten tu rol: <b>{n}</b>',{n:esc(kin.join(', '))})}</p>`:'',wolvesKnown.length?`<p>${T('Los lobos son: <b>{n}</b>',{n:esc(wolvesKnown.join(', '))})}</p>`:'',charmedNames.length?`<p>${T('Encantados: <b>{n}</b>',{n:esc(charmedNames.join(', '))})}</p>`:'',dousedNames.length?`<p>${T('Rociados con gasolina: <b>{n}</b>',{n:esc(dousedNames.join(', '))})}</p>`:'',p.charmed?`<p>${T(G('Estás encantado por el Flautista.','Estás encantada por el Flautista.'))}</p>`:'',rl.night&&rl.night.effect==='witch'?`<p>${T('Poción de vida: <b>{a}</b> · Poción de muerte: <b>{b}</b>',{a:T((p.spent||{}).heal?'usada':'disponible'),b:T((p.spent||{}).kill?'usada':'disponible')})}</p>`:''].join('');
  const panel=x=>`<div class="role">${emb(p.role,'lg')}<p class="eyebrow" style="margin:0 0 4px">${T('Tu rol')}</p><h2>${esc(rn(p.role,myG()))}</h2><p>${esc(rl.desc)}</p><button class="more" data-info="${p.role}">${T('Ver reglas completas')}</button>${facts?`<div class="info">${facts}</div>`:''}${p.note?`<div class="note">${esc(M(p.note))}${trS(p.note)}</div><button class="btn alt" id="nt">${T('Entendido')}</button>`:''}${lovCard}${x||''}<button class="btn" id="cc">${T('Ocultar carta')}</button></div>`;
  const cardView=x=>{
    const anim=Date.now()-APP.cardAt<700,both=`<div class="inner">${backFace(false)}<div class="face bk">${panel(x)}</div></div>`;
    return APP.card?`<div class="flip open${anim?' go':''}">${both}</div>`:anim&&APP.cardAt?`<div class="flip back">${both}</div>`:backFace(true);
  };
  if(ph==='lobby'){
    const L=ls(),vibCard=canVibrate()?`<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('bell')}</span><h2>${T('Vibración')}</h2></span></div><label class="opt" style="border-top:0;padding-top:2px"><span class="ot"><b>${T('Vibrar al amanecer y al abrirse una votación')}</b></span><input type="checkbox" id="vib"${APP.VIB?' checked':''}><i class="sw" aria-hidden="true"></i></label></div>`:'';
    show(`${phase('users',T('Hola, {n}',{n:esc(p.name)}),`<p class="sub">${T('Ya estás en la sala. La partida empieza cuando la mesa la inicie.')}</p>`,{br:1})}<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('users')}</span><h2>${T('En la sala')}</h2></span><span class="badge">${L.length}</span></div><div class="chips">${L.map(x=>chip(x.name)).join('')}</div></div><div class="center"><button class="linkb" id="rn">${ic('edit')}${T('Cambiar mi nombre')}</button></div><div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('globe')}</span><h2>${T('Idioma')}</h2></span></div>${langSw('l')}<div>${bilSw()}</div></div><div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('mic')}</span><h2>${T('Cómo te nombra el narrador')}</h2></span></div>${genSw(false)}</div>${vibCard}`);
    on('rn',renameSheet);
    const vb=document.getElementById('vib');if(vb)vb.onchange=ev=>{APP.VIB=ev.target.checked;try{localStorage.setItem('aw-vib',APP.VIB?'1':'0')}catch(e){}};
    return;
  }
  if(ph==='end'){show(`${phase('trophy',winText(S.winner),endMsg(),{cls:'win',br:1})}${rolesTable()}${chronView()}<div class="endact">${dlBtn()}</div>`);on('dl',downloadChron);return}
  if(ph==='roles'){
    show(`${phase('cards',T('Tu carta'),`<p class="sub">${T('Mirala sin que nadie vea tu pantalla.')}</p>`)}${cardView()}${p.ready?`<div class="slpbar ok">${ic('check')}<span>${T('Listo. Esperando a los demás…')}</span></div>`:`<button class="btn" id="ok">${ic('check')}${T('Ya vi mi rol')}</button>`}${deckBtn}`);
    on('ok',()=>{APP.card=false;set(ref(db,`rooms/${code}/players/${me}/ready`),true)});return;
  }
  if(!p.alive){
    if(p.shoot&&!p.shootT){
      show(`${phase('target',T(G('Fuiste eliminado','Fuiste eliminada')),`<p class="sub">${T('Elegí a quién llevarte con vos.')}</p>`)}${turnBar()}<div class="card huntcard"><div class="grid" style="margin-top:0">${A.map(x=>`<button data-s="${x.id}">${av(x.name)}<span class="nmx">${esc(x.name)}</span></button>`).join('')}</div></div>`);
      $.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>set(ref(db,`rooms/${code}/players/${me}/shootT`),b.dataset.s));return;
    }
    show(`${phase('eyeoff',T(G('Estás eliminado','Estás eliminada')),`<p class="sub">${T('Seguí la partida en silencio, sin dar pistas.')}</p>`)}${deckBtn}`);return;
  }
  if(ph==='night'){
    const step=!!S.step;
    const baseNc=step?stepCfg(p.role,S.step):null,dbl=!!(S.frenzy&&S.step==='lobo');
    const nc=baseNc&&dbl?{...baseNc,pick:2}:baseNc,ncx=step?stepTxt(p.role,S.step):null,grp=!!(nc&&nc.group),spent=p.spent||{};
    const mine=!!nc&&!(nc.once&&p.used)&&!exhausted(nc,spent),done=APP.ACT[me]&&APP.ACT[me].key===S.key;
    const grid=(sub,opts,extra='',hl=null,top='')=>show(`${phase('moon',T('Es de noche'),`<p class="sub">${sub}</p>`)}${turnBar()}${top}<div class="grid">${opts.map(x=>`<button data-t="${x.id}"${(Array.isArray(hl)?hl.includes(x.id):x.id===hl)?' class="on"':''}>${av(x.name)}<span class="nmx">${esc(x.name)}</span></button>`).join('')}</div>${extra}`);
    if(mine&&(grp||!done)){
      let sub=(dbl?T('Esta noche atacan a <b>dos víctimas</b> por la muerte del Lobo cachorro.')+' ':'')+esc(ncx.ask),opts=ncx.options?ncx.options.map(o=>({id:o.id,name:o.label})):nc.targets(me,A,ctxOf(p)),extra='',top='';
      if(nc.effect==='witch'){
        const v=p.victim;
        sub=(v&&PL[v]?T('Esta noche los lobos atacaron a <b>{n}</b>.',{n:nm(v)}):T('Esta noche los lobos no atacaron a nadie.'))+(spent.kill?'':T(' Tocá un nombre para usar la poción de muerte.'));
        if(spent.kill)opts=[];
        if(v&&PL[v]&&!spent.heal)extra+=`<button class="btn" id="hl">${T('Usar la poción de vida en {n}',{n:nm(v)})}</button>`;
        extra+=`<button class="btn alt" id="no">${T('No usar pociones')}</button>`;
      }
      if(nc.effect==='bite'){
        const v=p.victim;opts=[];
        sub=v&&PL[v]?T('Esta noche la manada eligió a <b>{n}</b>. Podés infectarlo para convertirlo en lobo.',{n:nm(v)}):T('Esta noche los lobos no atacaron a nadie.');
        if(v&&PL[v])extra+=`<button class="btn" id="bt">${T('Infectar a {n} (se convierte en lobo)',{n:nm(v)})}</button>`;
      }
      if(nc.effect==='pyro'){
        const dl=(p.dousedList||[]).filter(id=>PL[id]?.alive);
        if(dl.length)extra+=`<button class="btn" id="ig">${T(dl.length===1?'Prender fuego (1 rociado)':'Prender fuego ({n} rociados)',{n:dl.length})}</button>`;
      }
      if(p.last&&PL[p.last]&&!opts.some(x=>x.id===p.last)&&A.some(x=>x.id===p.last))sub+=T(' Esta noche no podés repetir a {n}.',{n:nm(p.last)});
      const need2=nc.pick===2&&opts.length>=2;
      if(need2){opts=opts.filter(x=>x.id!==APP.sel[0]);if(APP.sel.length)sub+=T(' Primero: <b>{n}</b>.',{n:nm(APP.sel[0])})}
      if(grp&&(p.mates||[]).length){
        const liveMates=(p.mates||[]).filter(id=>PL[id]?.alive);
        const newSet=new Set((p.newMates||[]).filter(id=>PL[id]?.alive));
        const newNames=[...newSet].map(id=>PL[id].name);
        if(liveMates.length){
          const packIds=[me,...liveMates];
          top=`<div class="card packcard"><div class="ch"><span class="ch-l"><span class="ai warn">${ic('users')}</span><h2>${T('Tu manada')}</h2></span><span class="badge warn">${packIds.length}</span></div>
            ${newNames.length?`<div class="packnew">${T(newNames.length===1?'¡Se sumó un nuevo lobo a la manada: {n}!':'¡Se sumaron nuevos lobos a la manada: {n}!',{n:esc(newNames.join(', '))})}</div>`:''}
            <div class="chips">${packIds.map(id=>`<span class="chip${newSet.has(id)?' newm':''}">${av(PL[id].name)}${esc(PL[id].name)}${id===me?` <small class="pm-me">${T('(vos)')}</small>`:''}${newSet.has(id)?` <span class="tag newt">${T('Nuevo')}</span>`:''}</span>`).join('')}</div></div>`;
          const fmtT=v=>Array.isArray(v)?v.map(nm).join(' · '):nm(v);
          extra+=`<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('users')}</span><h2>${T('Votos de la manada')}</h2></span></div>${packIds.map(id=>{const v=APP.PACK[id]&&APP.PACK[id].key===S.key?APP.PACK[id]:null;return `<div class="rowl"><span class="rl-p">${av(PL[id].name)}<span>${id===me?T('Vos'):nm(id)}</span></span><b${v?'':' class="pm-wait"'}>${v?fmtT(v.t):T('eligiendo…')}</b></div>`}).join('')}<p class="sub">${T('Podés cambiar tu voto. Si a los 25 segundos de votar todos no coinciden, decide la mayoría.')}</p></div>`;
        }
      }
      if(nc.optional)extra+=`<button class="btn alt" id="no">${T('No hacer nada')}</button>`;
      else if(!opts.length&&nc.effect!=='witch'&&!(nc.effect==='pyro'&&(p.dousedList||[]).some(id=>PL[id]?.alive))){sub+=T(' No hay a quién elegir esta noche.');extra+=`<button class="btn" id="no">${T('Continuar')}</button>`}
      grid(sub,opts,extra,grp&&done?APP.ACT[me].t:null,top);
      const act=v=>{set(ref(db,`rooms/${code}/act/${me}`),{key:S.key,t:v});if(grp&&rl.pack)set(ref(db,`rooms/${code}/pack/${me}`),{key:S.key,t:v}).catch(()=>{})};
      $.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{
        const t=b.dataset.t;
        if(need2){if(!APP.sel.length){APP.sel=[t];hooks.draw()}else{const a=[APP.sel[0],t];APP.sel=[];act(a)}}
        else act(t);
      });
      on('no',()=>{APP.sel=[];act('none')});
      on('hl',()=>act('heal'));
      on('bt',()=>act('bite'));
      on('ig',()=>act('ignite'));
      return;
    }
    if(S.hunt){show(`${phase('target',T('Último disparo'),msgP(S.msg))}`);return}
    show(`${phase('moon',T('Es de noche'),`<p class="sub">${T(mine&&done?'Listo. Esperá a que el narrador indique cerrar los ojos.':'Mantené los ojos cerrados.')}</p>`,{br:1})}${p.info?`<div class="card infocard"><div class="ch"><span class="ch-l"><span class="ai">${ic('cards')}</span><p class="eyebrow" style="margin:0">${T('Resultado')}</p></span></div><p class="infotx">${esc(M(p.info))}</p>${trS(p.info)}</div>`:''}`);
    return;
  }
  if(ph==='day'){
    const hasStmr=VOTE&&VOTE.status==='second'&&(S.suntil||S.srem!=null),hasVtmr=VOTE&&VOTE.status==='voting'&&(S.vuntil||S.vrem!=null);
    let h=`${phase('sun',T('Día {n}',{n:S.n||''}),msgP(S.msg))}${S.paused?pauseBanner():''}`;
    if(!VOTE&&!APP.picking&&!S.hunt&&!S.paused)h+=`<div class="card dayctrl">${S.vleft===0?`<div class="slpbar" style="margin-top:0">${ic('vote')}<span>${T('Se alcanzó el límite de votaciones por hoy.')}</span></div>`:`<button class="btn" id="ov" style="margin-top:0">${ic('vote')}${T('Abrir votación')}</button>`}<button class="btn alt slpbtn${p.ready?' on':''}" id="slp" aria-pressed="${p.ready?'true':'false'}">${ic(p.ready?'check':'moon')}${T(p.ready?G('Listo para dormir','Lista para dormir'):'Quiero pasar a la noche')}</button></div>`;
    if(!VOTE&&APP.picking)h+=`<div class="card votecard"><div class="ch"><span class="ch-l"><span class="ai">${ic('vote')}</span><h2>${T('¿Contra quién abrís la votación?')}</h2></span></div><div class="grid">${A.filter(x=>x.id!==me).map(x=>`<button data-o="${x.id}">${av(x.name)}<span class="nmx">${esc(x.name)}</span></button>`).join('')}</div><button class="btn alt" id="cn">${T('Cancelar')}</button></div>`;
    if(VOTE){
      h+=`<div class="card votecard"><div class="ch"><span class="ch-l"><span class="ai">${ic('vote')}</span><p class="eyebrow" style="margin:0">${T(VOTE.status==='second'?'Pedido de votación':'Votación en curso')}</p></span>${hasStmr?`<span class="badge" id="stmr"></span>`:hasVtmr?`<span class="badge" id="vtmr"></span>`:''}</div><h2>${T('Votación contra {n}',{n:nm(VOTE.target)})}</h2>${msgP(vSay(),' sm')}`;
      if(VOTE.status==='second'){
        if(VOTE.opener===me)h+=`<p class="sub">${T('Esperando que alguien la secunde.')}</p><button class="btn alt" id="cv">${T('Cancelar votación')}</button>`;
        else if(VOTE.target!==me)h+=`<button class="btn" id="sc">${ic('check')}${T('Secundar votación')}</button>`;
        else h+=`<p class="sub">${T('Están pidiendo votar contra vos.')}</p>`;
      }else{
        const v=(VOTE.votes||{})[me];
        h+=p.novote?`<p class="sub">${T('No podés votar: perdiste tu voto.')}</p>`:v===undefined?`<p style="margin:12px 0 0;font-weight:600">${T('¿Eliminar a esta persona?')}</p><div class="vote2"><button class="yes" data-v="1">${T('A favor')}</button><button data-v="0">${T('En contra')}</button></div>`:`<div class="slpbar ok">${ic('check')}<span>${T('Voto registrado. Esperando a los demás.')}</span></div>`;
        h+=liveVotes();
      }
      h+='</div>';
    }
    h+=voteBars()+`<div class="card"><div class="ch"><span class="ch-l"><span class="ai">${ic('users')}</span><h2>${T('Siguen en pie')}</h2></span><span class="badge">${A.length}</span></div><div class="chips">${A.map(x=>chip(shownName(x))).join('')}</div></div>${fallen()}${pubView()}${phrasesView()}`;
    const dc=rl.day;let x='';
    if(dc){
      if(!(dc.once&&p.used)&&!APP.DACT[me]&&!APP.dayPick)x=`<button class="btn alt" id="hw">${esc(dc.label)}</button>`;
      if(APP.dayPick)x=`<p class="sub">${esc(dc.ask)}</p><div class="grid">${dc.targets(me,A,ctxOf(p)).map(y=>`<button data-h="${y.id}">${av(y.name)}<span class="nmx">${esc(y.name)}</span></button>`).join('')}</div><button class="btn alt" id="hc">${T('Cancelar')}</button>`;
      if(APP.DACT[me])x=`<p class="sub">${T('Listo. Esperá el resultado.')}</p>`;
    }
    h+=cardView(x)+deckBtn;
    show(h);
    on('ov',()=>{APP.picking=true;hooks.draw()});on('cn',()=>{APP.picking=false;hooks.draw()});
    on('slp',()=>set(ref(db,`rooms/${code}/players/${me}/ready`),!p.ready).catch(()=>{}));
    on('hw',()=>{APP.dayPick=true;hooks.draw()});on('hc',()=>{APP.dayPick=false;hooks.draw()});
    $.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>{APP.dayPick=false;set(ref(db,`rooms/${code}/dact/${me}`),b.dataset.h)});
    $.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{APP.picking=false;
      voteTx(c=>c?undefined:{opener:me,target:b.dataset.o,status:'second',at:Date.now()})});
    on('cv',()=>set(ref(db,`rooms/${code}/vote`),null));
    on('sc',()=>voteTx(c=>c&&c.status==='second'&&c.opener!==me&&c.target!==me?{...c,status:'voting',second:me}:undefined));
    $.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>set(ref(db,`rooms/${code}/ballots/${me}`),{at:VOTE.at,v:+b.dataset.v}).catch(()=>{}));
    tickTimer();
  }
}
