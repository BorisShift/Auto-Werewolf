/* ============================================================
   Sonido ambiental y efectos (solo la mesa).
   Los audios viven en el repositorio Auto-Werewolf-Audio y se sirven con jsDelivr.
   Para probar audios locales: ?audio=http://localhost:8766/
   ============================================================ */
export const AUDIO_BASE='https://cdn.jsdelivr.net/gh/BorisShift/Auto-Werewolf-Audio@main/';
export const SND={
  /* Fondos en bucle */
  'fondo-noche':{loop:true,vol:.55},
  'fondo-dia':{loop:true,vol:.5},
  'fondo-final':{loop:true,vol:.5},
  /* Efectos */
  'reparto':{vol:.8},'anochecer':{vol:.8},'aullido':{vol:.9},'amanecer':{vol:.8},'muerte':{vol:.9},
  'votacion':{vol:.75},'eliminado':{vol:.85},'salvado':{vol:.75},'disparo':{vol:.9},'reloj':{vol:.7},
  'victoria-aldea':{vol:.9},'victoria-lobos':{vol:.9},'victoria-otros':{vol:.9}
};

const audioBase=(()=>{let b='';try{b=new URLSearchParams(location.search).get('audio')||''}catch(e){}b=b||AUDIO_BASE;return b&&!b.endsWith('/')?b+'/':b})();

export const AMB=(()=>{
  let ctx=null,master=null,bed=null,fxg=null,mode='off',on=true,duck=false,cur=null,vBed=1,vFx=1,onSt=null;
  const buf={},loading={};
  const clampV=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:1));
  try{
    on=localStorage.getItem('aw-amb')!=='0';
    const vb=localStorage.getItem('aw-vbed'),vf=localStorage.getItem('aw-vfx');
    if(vb!==null)vBed=clampV(parseFloat(vb));
    if(vf!==null)vFx=clampV(parseFloat(vf));
  }catch(e){}
  const apply=()=>{if(!master)return;const t=ctx.currentTime;master.gain.setTargetAtTime(on?1:0,t,.25);bed.gain.setTargetAtTime(vBed*(duck?.22:1),t,.3);fxg.gain.setTargetAtTime(vFx,t,.2)};
  const notify=()=>{if(onSt)try{onSt()}catch(e){}};
  /* Descarga y decodifica un sonido una sola vez. Devuelve null si no existe o no se puede leer. */
  function load(k){
    if(k in buf)return Promise.resolve(buf[k]);
    if(!audioBase||!ctx)return Promise.resolve(null);
    return loading[k]||(loading[k]=fetch(audioBase+k+'.mp3',{cache:'no-cache'})
      .then(r=>r.ok?r.arrayBuffer():null)
      .then(a=>a?new Promise((res,rej)=>ctx.decodeAudioData(a,res,rej)):null)
      .catch(()=>null)
      .then(b=>{try{b=b&&prep(k,b)}catch(e){}buf[k]=b;notify();return b}));
  }
  /* Iguala el volumen (fondos a -20 dB, efectos a -18 dB) y funde los últimos 2 s sobre los primeros para bucles sin "clic". */
  function prep(k,b){
    const loop=SND[k]?.loop,ch=[...Array(b.numberOfChannels)].map((_,i)=>b.getChannelData(i));
    let ss=0,pk=0,n=0;for(const d of ch)for(let i=0;i<d.length;i++){const v=d[i];ss+=v*v;n++;const a=v<0?-v:v;if(a>pk)pk=a}
    const rms=Math.sqrt(ss/(n||1));
    if(rms>1e-5&&pk>0){const g=Math.min(Math.pow(10,(loop?-20:-18)/20)/rms,.95/pk);for(const d of ch)for(let i=0;i<d.length;i++)d[i]*=g}
    if(!loop)return b;
    const L=b.length,X=Math.min(Math.round(b.sampleRate*2),Math.floor(L/4)),N=L-X;
    if(X<64)return b;
    const o=ctx.createBuffer(b.numberOfChannels,N,b.sampleRate);
    ch.forEach((d,c)=>{const w=o.getChannelData(c);w.set(d.subarray(0,N));
      for(let i=0;i<X;i++){const t=i/X*Math.PI/2;w[i]=d[i]*Math.sin(t)+d[N+i]*Math.cos(t)}});
    return o;
  }
  function init(){
    try{
      if(!ctx){
        const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
        ctx=new AC();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
        /* bed: fondo (baja cuando habla el narrador). fxg: efectos (siempre al mismo volumen). */
        bed=ctx.createGain();bed.connect(master);fxg=ctx.createGain();fxg.gain.value=1;fxg.connect(master);
        apply();Object.keys(SND).forEach(load);setMode(mode,true);notify();
      }
      if(ctx.state==='suspended')ctx.resume();
    }catch(e){}
  }
  const XFADE=2.4,STEPS=32;
  const fadeCurve=(from,to)=>{const c=new Float32Array(STEPS);for(let i=0;i<STEPS;i++){const x=i/(STEPS-1);c[i]=to>from?from+(to-from)*Math.sin(x*Math.PI/2):to+(from-to)*Math.cos(x*Math.PI/2)}return c};
  function ramp(g,to,dur){
    const t=ctx.currentTime,from=Math.max(0,g.gain.value);
    g.gain.cancelScheduledValues(t);g.gain.setValueAtTime(from,t);
    try{g.gain.setValueCurveAtTime(fadeCurve(from,to),t,dur)}catch(e){g.gain.linearRampToValueAtTime(to,t+dur)}
  }
  function stopBed(dur=XFADE){
    if(!cur)return;const c=cur;cur=null;const t=ctx.currentTime;
    ramp(c.g,0,dur);
    try{c.s.stop(t+dur+.08)}catch(e){setTimeout(()=>{try{c.s.stop()}catch(e2){}},dur*1000+150)}
  }
  async function setMode(m,force){
    if(m===mode&&!force)return;mode=m;if(!ctx)return;
    const k={night:'fondo-noche',day:'fondo-dia',end:'fondo-final'}[m];
    if(k&&cur&&cur.k===k&&!force)return;
    const b=k?await load(k):null;
    if(mode!==m)return;
    const had=!!cur;
    stopBed(XFADE);
    if(b){
      const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;s.loop=true;
      g.gain.setValueAtTime(0,ctx.currentTime);
      s.connect(g);g.connect(bed);s.start();
      ramp(g,SND[k].vol,had?XFADE:1.4);
      cur={s,g,k};
    }
  }
  async function fx(k){
    if(!ctx||!on)return;
    const b=await load(k);
    if(!b)return;
    const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=SND[k]?.vol??.8;s.connect(g);g.connect(fxg);s.start();
  }
  return {init,fx,setMode,
    howl:()=>fx('aullido'),
    duck(d){duck=d;apply()},
    isOn:()=>on,
    getBedVol:()=>vBed,
    getFxVol:()=>vFx,
    setBedVol(v){vBed=clampV(v);try{localStorage.setItem('aw-vbed',String(vBed))}catch(e){}init();apply()},
    setFxVol(v){vFx=clampV(v);try{localStorage.setItem('aw-vfx',String(vFx))}catch(e){}init();apply()},
    onStatus(f){onSt=f},
    status(){const ks=Object.keys(SND),done=ks.filter(k=>k in buf).length,ok=ks.filter(k=>!!buf[k]).length;return {started:!!ctx,total:ks.length,done,ok}},
    toggle(){on=!on;try{localStorage.setItem('aw-amb',on?'1':'0')}catch(e){}init();apply()}};
})();
