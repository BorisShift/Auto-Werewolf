/* ============================================================
   Vista para el proyector (?ver=ABCD): solo lectura pública, sin controles ni secretos.
   ============================================================ */
import {T,winText} from "./i18n.js";
import {APP,$,esc,on,ls,alive,nm,shownName} from "./state.js";
import {phase,chip,tiles,langSw,bilSw,msgP,rolesTable,endMsg,voteBars,liveVotes,turnBar,deckMini,fallen,readyCard,pubView,pauseBanner,chronView,vSay,timeUp,tickTimer,showQR,downloadChron,dlBtn} from "./ui.js";

export function drawView(){
  const S=APP.S,VOTE=APP.VOTE,p=S.phase,A=alive();
  if(p==='lobby'){
    const L=ls();
    $.innerHTML=`<div class="cols lt"><div><div class="card joincard"><p class="eyebrow">${T('Código de la sala')}</p>${tiles(APP.code)}<div class="qr" id="qr" role="img" aria-label="${T('Código QR para entrar a la sala')}"></div><p class="sub">${T('Entren con el QR o con este código.')}</p></div></div>
      <div><div class="card"><div class="ch"><h2>${T('Jugadores')}</h2><span class="badge">${L.length}</span></div><div class="chips">${L.map(x=>chip(x.name)).join('')||`<span class="sub">${T('Todavía no entró nadie. Compartí el código.')}</span>`}</div></div>
      <div class="card"><h2>${T('Idioma')}</h2>${langSw('l')}<div class="center">${bilSw()}</div></div></div></div>`;
    showQR();return;
  }
  if(p==='roles'){
    $.innerHTML=`${phase('cards',T('Repartiendo roles'),`<p class="sub">${T('Cada jugador mira su carta en su celular y confirma.')}</p>`,{br:1})}${readyCard()}${deckMini()}`;return;
  }
  if(p==='night'){$.innerHTML=`${phase('moon',T('Noche {n}',{n:S.n||''}),msgP(S.msg),{br:1})}${turnBar()}`;return}
  if(p==='day'){
    const V=A.filter(x=>!x.novote),nv=VOTE?Object.keys(VOTE.votes||{}).length:0,slp=A.filter(x=>x.ready).length;
    const hasTmr=S.until||S.rem!=null,hasStmr=VOTE&&VOTE.status==='second'&&(S.suntil||S.srem!=null),hasVtmr=VOTE&&VOTE.status==='voting'&&(S.vuntil||S.vrem!=null);
    $.innerHTML=`${phase('sun',T('Día {n}',{n:S.n||''}),msgP(S.msg))}
    ${S.paused?pauseBanner():''}
    <div class="cols"><div>
    ${hasTmr?`<div class="card tmr"><span><p class="eyebrow" style="margin:0">${T('Tiempo de debate')}${S.paused?` · <span class="tag">${T('En pausa')}</span>`:''}</p></span><b id="tmr"></b></div>${timeUp()}`:''}
    ${VOTE?`<div class="card"><div class="ch"><p class="eyebrow" style="margin:0">${T(VOTE.status==='second'?'Pedido de votación':'Votación en curso')}</p>${hasStmr?`<span class="badge" id="stmr"></span>`:hasVtmr?`<span class="badge" id="vtmr"></span>`:''}</div><h2>${T('Votación contra {n}',{n:nm(VOTE.target)})}</h2>${msgP(vSay(),' sm')}${VOTE.status==='voting'&&APP.CFGR.openVote?`<p class="sub">${T('Votos: {a} de {b}.',{a:nv,b:V.length})}</p><div class="bar"><i style="width:${100*nv/Math.max(1,V.length)}%"></i></div>${liveVotes()}`:''}</div>`:''}
    ${voteBars()}${S.hunt?turnBar():''}
    ${slp&&!VOTE&&!S.hunt?`<p class="sub c" style="font-size:13.5px;margin-top:10px">${T('Quieren ir a dormir: {a} de {b}',{a:slp,b:A.length})}</p>`:''}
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
