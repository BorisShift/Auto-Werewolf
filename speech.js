/* ============================================================
   Voz del narrador (Web Speech API, solo la mesa).
   ============================================================ */
import {LANG,T,M,voiceLangOk,voiceLangScore} from "./i18n.js";
import {AMB} from "./audio.js";

const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* Los navegadores solo dejan hablar después de un toque del usuario: esto "desbloquea" la voz dentro de ese toque. */
export const unlockAudio=()=>{AMB.init();try{const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u)}catch(e){}};

let VOICES=[],VP=null,sayId=0;
/* Velocidad del narrador (la elige la mesa): más lenta ayuda a quienes están aprendiendo el idioma. */
export const RATES=[[.7,'Muy lenta'],[.8,'Lenta'],[.9,'Un poco lenta'],[1,'Normal'],[1.1,'Un poco rápida'],[1.2,'Rápida']];
let RATE=1;try{const r=+localStorage.getItem('aw-rate');if(RATES.some(([v])=>v===r))RATE=r}catch(e){}
export const rateLabel=()=>T((RATES.find(([v])=>v===RATE)||RATES[3])[1]);
export function stepRate(d){
  const i=Math.min(RATES.length-1,Math.max(0,RATES.findIndex(([v])=>v===RATE)+d));
  RATE=RATES[i][0];try{localStorage.setItem('aw-rate',String(RATE))}catch(err){}
  return rateLabel();
}

let lastSay=null,talking=false,fastMode=false;
export const setFastSpeech=v=>{fastMode=!!v};
export const rptSync=()=>{const rp=document.getElementById('rpt');if(rp)rp.disabled=talking||!lastSay};
export const repeatLast=()=>{if(!talking&&lastSay)say(lastSay)};

const vKey=()=>LANG==='en'?'aw-voz-en':'aw-voz';
const isNat=v=>!!v&&/natural|neural|online/i.test(v.name);
const vScore=v=>{
  const n=v.name,l=v.lang.toLowerCase().replace('_','-');let s=0;
  if(isNat(v))s+=100;else if(/premium|enhanced|siri|mejorada/i.test(n))s+=70;else if(/google/i.test(n))s+=60;
  s+=voiceLangScore(l);
  if(!v.localService)s+=2;
  return s;
};
export const loadV=()=>{try{VP=localStorage.getItem(vKey())}catch(e){VP=null}VOICES=window.speechSynthesis?speechSynthesis.getVoices().filter(v=>voiceLangOk(v.lang)):[]};
export const setVoicePref=name=>{VP=name;try{localStorage.setItem(vKey(),VP)}catch(err){}refreshVoiceUI()};
const curV=()=>VOICES.find(v=>v.name===VP)||[...VOICES].sort((a,b)=>vScore(b)-vScore(a))[0];

export function refreshVoiceUI(){
  const sel=document.getElementById('vs');if(!sel)return;
  const list=[...VOICES].sort((a,b)=>vScore(b)-vScore(a)),cur=curV();
  sel.innerHTML=list.map(v=>`<option value="${esc(v.name)}"${cur&&v.name===cur.name?' selected':''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')||`<option>${T(LANG==='en'?'No hay voces en inglés en este dispositivo':'No hay voces en español en este dispositivo')}</option>`;
  const h=document.getElementById('vh');
  if(h)h.textContent=isNat(cur)?T('Voz neural detectada: suena natural.'):T('Esta voz es del sistema y puede sonar robótica. Para la más natural, usá Microsoft Edge en una computadora: trae voces neurales gratuitas, incluso en español de Paraguay.');
}

if(typeof window!=='undefined'&&window.speechSynthesis){loadV();speechSynthesis.onvoiceschanged=()=>{loadV();refreshVoiceUI()}}

const chunks=t=>{
  const out=[];let c='';
  for(const s of (t.match(/[^.!?]+[.!?]*/g)||[t]).map(x=>x.trim()).filter(Boolean)){
    if(c&&c.length+s.length>200){out.push(c);c=s}else c=c?c+' '+s:s;
  }
  if(c)out.push(c);return out;
};

/* Acepta texto o mensajes de la mesa (se arman en el idioma de este dispositivo). */
export function say(x,forceSpeak=false){
  const t=M(x).trim();if(!t)return sleep(0);
  const my=++sayId;lastSay=x;
  if(fastMode&&!forceSpeak){try{speechSynthesis.cancel()}catch(e){}return sleep(200+t.length*4)}
  return new Promise(res=>{
    const ss=window.speechSynthesis;
    if(!ss){setTimeout(res,800+t.length*60);return}
    ss.cancel();AMB.duck(true);talking=true;rptSync();
    const parts=chunks(t),v=curV();
    let left=parts.length,d=0;const fin=()=>{if(!d){d=1;if(my===sayId){AMB.duck(false);talking=false;rptSync()}res()}};
    setTimeout(fin,6000+t.length*160);
    const done=()=>{if(my!==sayId||--left<=0)fin()};
    for(const p of parts){
      const u=new SpeechSynthesisUtterance(p);
      u.lang=v?v.lang:(LANG==='en'?'en-US':'es-ES');if(v)u.voice=v;
      u.rate=(isNat(v)?1.02:.96)*RATE;u.pitch=isNat(v)?1:.97;
      u.onend=done;u.onerror=done;
      ss.speak(u);
    }
  });
}
