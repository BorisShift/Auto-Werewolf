/* ============================================================
   Modo simulación (?sim): bots controlados por la mesa.
   ============================================================ */
import {db,ref,update} from "./firebase.js";
import {R,actsIn,stepCfg} from "./engine.js";
import {APP,shuffle,pick,put,voteTx,ls,alive,ctxOf,exhausted,ping} from "./state.js";

const BOTN=['Ana','Beto','Caro','Dani','Eli','Fede','Gabi','Hugo','Inés','Juan','Kari','Leo','Mora','Nico','Oli','Pau'];
const BOTG={Ana:'f',Caro:'f',Inés:'f',Kari:'f',Mora:'f',Beto:'m',Fede:'m',Hugo:'m',Juan:'m',Leo:'m',Nico:'m'};
const BOTQ=new Set();

export const clearBots=()=>BOTQ.clear();

export async function addBots(n){
  const used=new Set(ls().map(x=>x.name.toLowerCase())),u={};
  for(let i=0;i<n;i++){
    const name=BOTN.find(x=>!used.has(x.toLowerCase()))||'Bot '+(used.size+1);
    used.add(name.toLowerCase());
    u[`rooms/${APP.code}/players/bot_${Math.random().toString(36).slice(2,8)}`]={name,alive:true,ready:false,bot:true,...(BOTG[name]?{g:BOTG[name]}:{})};
  }
  await update(ref(db),u);
}

function botChoice(b){
  const S=APP.S,baseNc=stepCfg(b.role,S.step),nc=baseNc&&S.frenzy&&S.step==='lobo'?{...baseNc,pick:2}:baseNc,A=alive();
  if(!nc)return 'none';
  if(nc.options)return pick(nc.options).id;
  if(nc.effect==='witch'){
    const sp=b.spent||{},v=b.victim,x=Math.random();
    if(v&&!sp.heal&&x<.35)return 'heal';
    if(!sp.kill&&x>.8){const o=nc.targets(b.id,A,ctxOf(b));if(o.length)return pick(o).id}
    return 'none';
  }
  if(nc.effect==='bite')return b.victim&&Math.random()<.35?'bite':'none';
  if(nc.effect==='pyro'){
    const dl=(b.dousedList||[]).filter(id=>A.some(x=>x.id===id)),opts=nc.targets(b.id,A,ctxOf(b));
    if(dl.length&&(!opts.length||dl.length>=2&&Math.random()<.65))return 'ignite';
    return opts.length?pick(opts).id:'none';
  }
  if(nc.group){const m=ls().find(x=>x.id!==b.id&&actsIn(x.role,S.step)&&APP.ACT[x.id]?.key===S.key);if(m)return APP.ACT[m.id].t}
  const opts=nc.targets(b.id,A,ctxOf(b));if(!opts.length)return 'none';
  if(nc.optional&&Math.random()<.4)return 'none';
  if(nc.pick===2){if(opts.length===1)return opts[0].id;const s=shuffle([...opts]);return [s[0].id,s[1].id]}
  return pick(opts).id;
}

const bput=(p,v)=>put(p,v).catch(()=>{});

export function botTick(){
  const S=APP.S,VOTE=APP.VOTE,MEM=APP.MEM;
  if(!S||!APP.code)return;
  const bots=ls().filter(p=>p.bot);if(!bots.length)return;
  const later=(k,f)=>{if(BOTQ.has(k))return;BOTQ.add(k);setTimeout(()=>{try{f()}catch(e){console.warn(e)}},APP.FAST?150+Math.random()*450:800+Math.random()*2500)};
  const A=alive();
  if(S.phase==='roles')bots.filter(b=>!b.ready).forEach(b=>later('r'+b.id+(MEM.g||''),()=>bput(`players/${b.id}/ready`,true)));
  bots.filter(b=>!b.alive&&b.shoot&&!b.shootT).forEach(b=>later('h'+b.id+S.key,()=>{const t=pick(alive());if(t)bput(`players/${b.id}/shootT`,t.id)}));
  if(S.phase==='night'&&S.step&&S.key){
    bots.filter(b=>b.alive).forEach(b=>{
      const nc=stepCfg(b.role,S.step);
      if(nc&&!(nc.once&&b.used)&&!exhausted(nc,b.spent)){
        if(APP.ACT[b.id]?.key===S.key)return;
        later('a'+S.key+b.id,()=>{if(!APP.S||APP.S.key===undefined)return;const v=botChoice(b);bput(`act/${b.id}`,{key:APP.S.key,t:v});if(nc.group&&R[b.role].pack)bput(`pack/${b.id}`,{key:APP.S.key,t:v})});
      }else if(!(APP.SUS[b.id]||{})[S.key]){
        later('s'+S.key+b.id,()=>{const t=pick(A.filter(x=>x.id!==b.id));if(t&&APP.S?.key)bput(`sus/${b.id}/${APP.S.key}`,t.id)});
      }
    });
  }
  if(S.phase==='day'&&!S.hunt&&!S.paused){
    const vk=VOTE?VOTE.opener+VOTE.target+(VOTE.at||'')+S.n:'';
    bots.filter(b=>b.alive&&R[b.role]?.day&&!(R[b.role].day.once&&b.used)&&!APP.DACT[b.id]).forEach(b=>later('d'+b.id+S.n+(MEM.g||''),()=>{
      const dc=R[b.role]?.day;if(!dc||!APP.S||APP.S.phase!=='day'||Math.random()>=.35)return;
      const t=pick(dc.targets(b.id,alive(),ctxOf(b)));if(t)bput(`dact/${b.id}`,t.id);
    }));
    if(VOTE&&VOTE.status==='second'){const c=bots.find(b=>b.alive&&b.id!==VOTE.opener&&b.id!==VOTE.target);if(c)later('2'+vk,()=>voteTx(v=>v&&v.status==='second'?{...v,status:'voting',second:c.id}:undefined))}
    if(VOTE&&VOTE.status==='voting')bots.filter(b=>b.alive&&!b.novote&&(VOTE.votes||{})[b.id]===undefined).forEach(b=>later('v'+vk+b.id,()=>bput(`ballots/${b.id}`,{at:VOTE.at,v:Math.random()<.55?1:0})));
    if(APP.AUTO&&!VOTE){
      const k='auto'+S.n+'|'+(S.res?S.res.at:'0')+(MEM.g||'');
      if(S.res||S.vleft===0)later(k,()=>{if(!APP.VOTE&&APP.S?.phase==='day'){APP.goSleep=true;ping()}});
      else{const bs=bots.filter(b=>b.alive);if(bs.length)later(k,()=>{const o=pick(bs),ts=alive().filter(x=>x.id!==o.id);if(ts.length&&!APP.VOTE)voteTx(c=>c?undefined:{opener:o.id,target:pick(ts).id,status:'second',at:Date.now()})})}
    }
  }
}
