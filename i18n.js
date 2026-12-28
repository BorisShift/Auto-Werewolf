/* ============================================================
   Idiomas de Auto-Werewolf (español e inglés).
   Cada celular elige su idioma y lo recuerda. La mesa narra en el idioma elegido en la mesa.

   Cómo funciona:
   - T('texto en español', {params}) traduce un texto de pantalla. El español es la clave: si falta la traducción, se ve en español.
     Los parámetros se escriben {así} dentro del texto.
   - Los textos de cada rol están en engine.js (español) y en ROLES_EN más abajo (inglés). RT(rol) devuelve la ficha en el idioma actual.
   - La mesa no guarda frases armadas en la base de datos: guarda mensajes como {k:'clave', ...datos}. Cada celular los arma
     en su idioma con M(mensaje). Un mensaje puede ser un texto suelto, una parte {k,...} o una lista de partes.
   Para sumar un texto nuevo: escribilo en español con T(...) y agregá su traducción en EN.
   Para sumar un mensaje nuevo de la mesa: agregá su clave en MSG.es y en MSG.en.
   ============================================================ */
import {R,LINKS,WINS} from './engine.js';

const STORE='aw-lang';
const detect=()=>{try{const s=localStorage.getItem(STORE);if(s==='es'||s==='en')return s}catch(e){}return /^en/i.test(navigator.language||'')?'en':'es'};
export let LANG=detect();
try{document.documentElement.lang=LANG}catch(e){}
export function setLang(l){
  if(l!=='es'&&l!=='en')return;
  LANG=l;try{localStorage.setItem(STORE,l)}catch(e){}
  try{document.documentElement.lang=l}catch(e){}
}

/* ---------- Textos de pantalla ---------- */
export const T=(s,p)=>{
  let x=LANG==='en'&&Object.prototype.hasOwnProperty.call(EN,s)?EN[s]:s;
  if(p)x=x.replace(/\{(\w+)\}/g,(m,k)=>k in p?p[k]:m);
  return x;
};

/* ---------- Roles ---------- */
const merged={};
function build(r,o){
  const x={...r,...o};
  if(r.night)x.night={...r.night,...(o.night||{})};
  if(r.night&&r.night.options)x.night.options=r.night.options.map((op,i)=>({...op,label:(o.night&&o.night.options&&o.night.options[i])||op.label}));
  if(r.day)x.day={...r.day,...(o.day||{})};
  if(r.win)x.win={...r.win,...(o.win||{})};
  if(r.onLynch)x.onLynch={...r.onLynch,...(o.onLynch||{})};
  return x;
}
/* ---------- Trato del jugador (jugador / jugadora) ----------
   Cada jugador elige al entrar si el narrador lo trata en masculino o femenino: 'm', 'f' o nada.
   Los mensajes de la mesa llevan g (el trato de la persona nombrada) y cada idioma lo usa a su manera:
   en español cambia la terminación (eliminado / eliminada); en inglés, el pronombre (he / she; sin elegir, they).
   GEN es el trato de quien usa este celular: cambia sus propias pantallas y las fichas de rol ("Jugás sola"). */
let GEN='';
export const setGender=g=>{GEN=g==='f'||g==='m'?g:''};
/* Terminación en español: o / a. */
export const oa=g=>g==='f'?'a':'o';
/* Elige entre la forma masculina y la femenina según el trato (por defecto, el de este celular). */
export const G=(m,f,g=GEN)=>g==='f'?f:m;
/* Pronombres en inglés: sin trato elegido, they (con el verbo en plural). */
const PRO={m:{s:'he',o:'him',p:'his',was:'was',is:'is',has:'has',es:'s'},f:{s:'she',o:'her',p:'her',was:'was',is:'is',has:'has',es:'s'},x:{s:'they',o:'them',p:'their',was:'were',is:'are',has:'have',es:''}};
const pr=g=>PRO[g==='f'||g==='m'?g:'x'];
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
/* Fichas en español que le hablan al jugador con palabras de género: se cambian solo si eligió "jugadora". */
const FEM_ES={
  tonto:[['quedás revelado','quedás revelada'],['Quedás revelado','Quedás revelada']],
  asesino:[['Jugás solo','Jugás sola'],['quedás último','quedás última'],['(o solo)','(o sola)']],
  piromano:[['Jugás solo','Jugás sola'],['quedás último','quedás última']],
  flautista:[['Jugás solo','Jugás sola']],
  curtidor:[['Estás harto','Estás harta']],
  mason:[['jugás solo','jugás sola']]
};
const fem=(r,pairs)=>{const f=s=>typeof s==='string'?pairs.reduce((x,[a,b])=>x.split(a).join(b),s):s;return {...r,desc:f(r.desc),how:f(r.how),cases:r.cases&&r.cases.map(f)}};
/* Ficha de un rol con los textos en el idioma actual (la lógica es siempre la de engine.js). */
export function RT(k){
  const r=R[k];if(!r)return r;
  if(LANG!=='en'||!ROLES_EN[k]){
    if(LANG==='es'&&GEN==='f'&&FEM_ES[k])return merged['f:'+k]||(merged['f:'+k]=fem(r,FEM_ES[k]));
    return r;
  }
  return merged[k]||(merged[k]=build(r,ROLES_EN[k]));
}
/* Nombre de un rol. Con g='f' y en español, la forma femenina cuando el rol nombra a una persona ("Ana era Cazadora").
   Los llamados del narrador y la lista de roles usan el nombre de siempre. */
const FEM_N={nino:'Niña traviesa',lobo:'Loba',doctor:'Doctora',cazador:'Cazadora',humano:'Humana maldita',alcalde:'Alcaldesa',
  tonto:'Tonta del pueblo',anciano:'Anciana',esbirro:'Esbirra',lobo_vidente:'Loba vidente',asesino:'Asesina en serie',curtidor:'Curtidora',aldeano:'Aldeana',
  mason:'Masona',tabernero:'Tabernera',silenciador:'Silenciadora',nino_salvaje:'Niña salvaje',lobo_cachorro:'Loba cachorra',lobo_alfa:'Loba alfa',piromano:'Pirómana'};
/* Y al revés: un rol que solo tiene nombre femenino, con g='m', va en masculino ("Beto era Brujo"). */
const MASC_N={bruja:'Brujo'};
export const rn=(k,g)=>(LANG==='es'&&(g==='f'&&FEM_N[k]||g==='m'&&MASC_N[k]))||RT(k)?.n||k;
/* Nombre con artículo, para frases: "a Werewolf", "the Seer". En español va sin artículo ("Ahora sos Lobo"). */
const ra=k=>{if(LANG!=='en')return rn(k);const a=ROLES_EN[k]?.art??'the';return a?`${a} ${rn(k)}`:rn(k)};
export const teamName=k=>(LANG==='en'?{aldea:'Village',lobos:'Werewolves',solo:'Loner',neutral:'Neutral'}:{aldea:'Aldea',lobos:'Lobos',solo:'Solitario',neutral:'Neutral'})[k]||k;
const linkT=l=>LANG==='en'?{...LINKS[l],...(LINKS_EN[l]||{})}:LINKS[l];
export const linkName=l=>linkT(l)?.n||l;

/* Texto de victoria. */
export function winText(w){
  if(WINS[w])return LANG==='en'?WIN_EN[w]:WINS[w].text;
  const r=RT(w);return r&&r.win?r.win.text:T('Terminó la partida.');
}

/* Error de armado de la partida (setupIssue de engine.js). */
export function setupText(e){
  if(!e)return null;
  const es={min:()=>'Hacen falta al menos 5 jugadores.',wolf:()=>'Tiene que haber al menos un lobo.',max:e=>`${rn(e.r)} admite como máximo ${e.m}.`,many:()=>'Hay más roles que jugadores.',half:()=>'El bando de los lobos debe ser menos de la mitad de los jugadores.'};
  const en={min:()=>'You need at least 5 players.',wolf:()=>'There must be at least one werewolf.',max:e=>`${rn(e.r)} allows at most ${e.m}.`,many:()=>'There are more roles than players.',half:()=>"The werewolves' team must be less than half of the players."};
  return ((LANG==='en'?en:es)[e.c]||(()=>''))(e);
}
/* Resumen del mazo en el lobby (con plurales). */
export function rolesSummary(n,lw,sp,ald){
  if(LANG==='en')return `With ${n} player${n===1?'':'s'}: <b>${lw}</b> on the werewolves' team, <b>${sp}</b> special role${sp===1?'':'s'} and <b>${ald}</b> villager${ald===1?'':'s'}.`;
  return `Con ${n} jugador${n===1?'':'es'}: <b>${lw}</b> del bando lobo, <b>${sp}</b> rol${sp===1?'':'es'} especial${sp===1?'':'es'} y <b>${ald}</b> aldeano${ald===1?'':'s'}.`;
}

/* ---------- Voz ---------- */
export const voiceLangOk=l=>new RegExp('^'+LANG,'i').test(l||'');
export function voiceLangScore(l){
  if(LANG==='en')return l==='en-us'?10:l==='en-gb'?8:/^en-(au|ca|ie|nz)/.test(l)?5:3;
  return l==='es-py'?12:/^es-(mx|us|419|ar|co|cl|uy)/.test(l)?8:l==='es-es'?4:0;
}

/* ---------- Frases del narrador ----------
   Cada grupo tiene la misma cantidad de frases en los dos idiomas: la mesa guarda el número de frase y cada celular la muestra en su idioma. */
const LINES={
  es:{
    night:['Cae la noche sobre el pueblo. Todos, cierren los ojos.','La luna se alza sobre el pueblo. Todos, cierren los ojos.','Las velas se apagan una a una. Es de noche: todos, cierren los ojos.','El pueblo se va a dormir y el silencio lo cubre todo. Cierren los ojos.'],
    dawn:['Amanece en el pueblo. Todos, abran los ojos y revisen su carta.','El sol asoma por el horizonte. Abran los ojos y revisen su carta.','Canta el gallo y el pueblo despierta. Abran los ojos y revisen su carta.'],
    dead:['Al amanecer, el pueblo descubre que','Con la primera luz llega la tragedia:','La noche dejó su marca.','Un grito rompe la calma de la mañana.'],
    none:['Esta noche no murió nadie.','Milagro: esta noche nadie murió.','El pueblo cuenta a los suyos y no falta nadie. Esta noche no murió nadie.'],
    debate:['Que comience el debate.','Pueblo, es hora de hablar: ¿quién es el lobo?','Miren a su alrededor. Alguien miente. Que empiece el debate.'],
    win:{
      aldea:['El último lobo cae y el pueblo por fin respira tranquilo. La aldea ha ganado.','La amenaza terminó. La aldea ha ganado.'],
      lobos:['Los aullidos cubren el pueblo y ya nadie puede detenerlos. Los lobos han ganado.','El pueblo cayó bajo los colmillos. Los lobos han ganado.'],
      amantes:['Solo quedan los amantes, tomados de la mano. Los amantes han ganado.','Contra todo y contra todos, el amor sobrevivió. Los amantes han ganado.']
    }
  },
  en:{
    night:['Night falls over the village. Everyone, close your eyes.','The moon rises over the village. Everyone, close your eyes.','The candles go out one by one. It is night: everyone, close your eyes.','The village goes to sleep and silence covers everything. Close your eyes.'],
    dawn:['Morning comes to the village. Everyone, open your eyes and check your card.','The sun peeks over the horizon. Open your eyes and check your card.','The rooster crows and the village wakes up. Open your eyes and check your card.'],
    dead:['At dawn, the village discovers that','With the first light comes tragedy:','The night has left its mark.','A scream breaks the calm of the morning.'],
    none:['Nobody died tonight.','A miracle: nobody died tonight.','The village counts its people and nobody is missing. Nobody died tonight.'],
    debate:['Let the debate begin.','Villagers, it is time to talk: who is the werewolf?','Look around you. Someone is lying. Let the debate begin.'],
    win:{
      aldea:['The last werewolf falls and the village can finally breathe again. The village wins.','The threat is over. The village wins.'],
      lobos:['Howls fill the village and nobody can stop them now. The werewolves win.','The village has fallen to their fangs. The werewolves win.'],
      amantes:['Only the lovers remain, hand in hand. The lovers win.','Against everything and everyone, love survived. The lovers win.']
    }
  }
};
export const lines=()=>LINES[LANG];

/* ---------- Mensajes de la mesa ----------
   mk('clave',{datos}) arma una parte (sin valores vacíos, que la base de datos no acepta). M(x) la muestra en el idioma actual. */
export const mk=(k,p={})=>{const o={k};for(const [a,b] of Object.entries(p))if(b!==undefined&&b!==null)o[a]=b;return o};
const arr=v=>!v?[]:Array.isArray(v)?v.filter(x=>x!=null):typeof v==='object'?Object.keys(v).sort((a,b)=>a-b).map(k=>v[k]):[v];
/* "Ana", "Ana y Beto", "Ana, Beto y Caro" */
export const andJoin=v=>{const a=arr(v).map(String);if(a.length<2)return a[0]||'';return a.slice(0,-1).join(', ')+(LANG==='en'?' and ':' y ')+a[a.length-1]};
const strip=s=>String(s||'').replace(/^[\p{Extended_Pictographic}️‍\s]+/u,'');
const optLabel=(r,o)=>(RT(r)?.night?.options||[]).find(x=>x.id===o)?.label||o;
const chronOf=(r,p,day)=>{const c=RT(r)?.[day?'day':'night'];const x=p.o!==undefined?optLabel(r,p.o):andJoin(p.t)||(LANG==='en'?'nobody':'nadie');return c&&c.chron?strip(c.chron(x)):''};
const line=p=>{const g=(p.w?LINES[LANG].win[p.w]:LINES[LANG][p.g])||[];return g.length?g[(p.i||0)%g.length]:''};
const MSG={
  es:{
    line,
    open:p=>{const r=RT(p.r).night;return `${r.call}, ${r.plural?'abran':'abre'} los ojos.`},
    close:p=>{const r=RT(p.r).night;return `${r.call}, ${r.plural?'cierren':'cierra'} los ojos.`},
    notice:p=>linkT(p.l)?.notice||'',
    resume:()=>'Retomamos la noche donde quedó. Todos, ojos cerrados.',
    dawn0:()=>'Amanece.',
    dawn1:()=>'Amanece. Revisen quién sigue vivo.',
    /* n: nombre de quien dispara.  s: segundos para elegir (0 = sin límite). */
    hunt:p=>p.n?`${p.n} era ${rn(p.r,p.g)}. ${p.s?`Tiene ${p.s} segundos para elegir a quién llevarse consigo.`:'Ahora elige a quién llevarse consigo.'}`:`${rn(p.r)}: elige a quién llevarse.`,
    kill:p=>{const f=RT(p.by)?.night?.killText;return f?f(p.n,p.g):`${p.n} murió durante la noche.`},
    ldeath:p=>{const f=linkT(p.l)?.deathText;return f?f(p.n,p.g):`${p.n} murió.`},
    shot:p=>`${p.n} murió por el disparo de ${p.s}.`,
    lynched:p=>`${p.n} fue eliminad${oa(p.g)} por votación.`,
    dropped:p=>`${p.n} abandonó la partida.`,
    dayfx:p=>p.e==='holy'?(p.s?`${p.n} murió por el agua bendita.`:`${p.n} murió: el agua bendita cayó sobre un inocente.`):`${p.n} murió.`,
    was:p=>`Era ${rn(p.r,p.g)}.`,
    wasp:p=>`(era ${rn(p.r,p.g)})`,
    nodeath:()=>'Esta noche no murió nadie.',
    nothing:()=>'No pasó nada.',
    saved:p=>`${p.n} se salva.`,
    spare:p=>{const f=RT(p.r)?.onLynch?.text;return f?f(p.n,p.g):`${p.n} sobrevive a la votación.`},
    tally:p=>`A favor: ${p.y||0}. En contra: ${p.no||0}.${p.m?` Sin votar: ${p.m}.`:''}`,
    insp:p=>`${p.n} es ${rn(p.r,p.g)}.`,
    inspT:p=>`${p.n} ${{aldea:'es de la aldea',lobos:'es de los lobos',solo:'juega por su cuenta',neutral:'juega por su cuenta'}[p.t]||'es un misterio'}.`,
    cmp:p=>p.same?`${p.a} y ${p.b} son del mismo bando.`:`${p.a} y ${p.b} son de bandos distintos.`,
    blind:()=>'Esta noche no pudiste ver nada.',
    chron:p=>chronOf(p.r,p,false),
    dchron:p=>chronOf(p.r,p,true),
    result:()=>'Resultado:',
    nowis:p=>`Ahora es ${rn(p.r,p.g)}.`,
    deal:p=>`${p.n}: ${rn(p.r,p.g)}`,
    noact:p=>`${rn(p.r)}: no actuó a tiempo.`,
    blocked:p=>`${rn(p.r)}: lo bloquearon esta noche.`,
    idle:p=>`${rn(p.r)}: no hizo nada esta noche.`,
    wheal:p=>`La Bruja usó la poción de vida en ${andJoin(p.t)}.`,
    wkill:p=>`La Bruja usó la poción de muerte en ${andJoin(p.t)}.`,
    abite:p=>`El Lobo alfa infectó a ${andJoin(p.t)}.`,
    pdouse:p=>`El Pirómano roció con gasolina a ${andJoin(p.t)}.`,
    pignite:p=>`El Pirómano prendió fuego a ${andJoin(p.t)}.`,
    swapped:p=>`${p.a} y ${p.b} intercambiaron roles.`,
    converted:p=>`${p.n} fue atacad${oa(p.g)} y se convirtió en ${rn(p.r,p.g)}.`,
    guarded:p=>`${p.g} recibió el ataque dirigido a ${p.n}.`,
    protected:p=>`${p.n} sobrevivió al ataque gracias a la protección.`,
    immune:p=>`${p.n} fue atacad${oa(p.g)}, pero el ataque no le hizo nada.`,
    resisted:p=>`${p.n} resistió el ataque.`,
    resnote:()=>'Esta noche te atacaron, pero resististe.',
    silenced:p=>`${p.n} perdió su voto para hoy.`,
    silnote:()=>'Esta noche te silenciaron: hoy no podés votar.',
    frenzy:()=>'La muerte del Lobo cachorro enfurece a la manada: la próxima noche atacarán a dos víctimas.',
    charmed:p=>`${andJoin(p.t)} quedaron bajo el hechizo del Flautista.`,
    charmnote:()=>'La música del Flautista te encantó.',
    shotlog:p=>`${p.n} disparó a ${p.t}.`,
    noshot:p=>`${p.n} no llegó a disparar.`,
    votelog:p=>`Votación contra ${p.t}: a favor ${p.y||0}, en contra ${p.no||0}${p.m?`, sin votar ${p.m}`:''}.${p.out?'':' Se salvó.'}`,
    win:p=>winText(p.w),
    lconv:p=>`${p.n} se convirtió en ${rn(p.r,p.g)} al morir su ${linkName(p.l)}.`,
    lconvnote:p=>linkT(p.l)?.convertText||`Murió tu ${linkName(p.l)}. Ahora sos ${rn(p.r,p.g)}.`,
    packnext:()=>'Desde la próxima noche actuás con tu nueva manada.',
    chose:p=>`Elegiste: ${optLabel(p.by,p.o)}. Ahora sos ${rn(p.r,p.g)}.`,
    copied:p=>`Copiaste a ${p.n}: ahora sos ${rn(p.r,p.g)}.`,
    swapnote:p=>`Tu rol cambió. Ahora sos ${rn(p.r,p.g)}.`,
    convnote:p=>`Te atacaron y te convertiste en ${rn(p.r,p.g)}.`,
    convpack:()=>'Actuás con tu nueva manada desde la próxima noche.',
    mates:p=>`Tus compañeros: ${andJoin(p.t)||'ninguno'}.`,
    h:p=>({deal:'Reparto',night:`Noche ${p.n}`,day:`Día ${p.n}`,end:'Final'})[p.p]||'',
    vcall:p=>`${p.o} abre una votación contra ${p.t}. ¿Alguien la secunda?`,
    vopen:p=>`Votación abierta contra ${p.t}. Todos voten.`,
    dtime:()=>'Se terminó el tiempo de debate. Es momento de votar o de ir a dormir.'
  },
  en:{
    line,
    open:p=>`${RT(p.r).night.call}, open your eyes.`,
    close:p=>`${RT(p.r).night.call}, close your eyes.`,
    notice:p=>linkT(p.l)?.notice||'',
    resume:()=>'We pick up the night where we left off. Everyone, eyes closed.',
    dawn0:()=>'Dawn breaks.',
    dawn1:()=>'Dawn breaks. Check who is still alive.',
    hunt:p=>{const x=pr(p.g);return p.n?`${p.n} was ${ra(p.r)}. ${p.s?`${cap(x.s)} ${x.has} ${p.s} seconds to choose who to take with ${x.o}.`:`Now ${x.s} choose${x.es} who to take with ${x.o}.`}`:`${rn(p.r)}: choose who to take with you.`},
    kill:p=>{const f=RT(p.by)?.night?.killText;return f?f(p.n,p.g):`${p.n} died during the night.`},
    ldeath:p=>{const f=linkT(p.l)?.deathText;return f?f(p.n,p.g):`${p.n} died.`},
    shot:p=>`${p.n} was shot by ${p.s}.`,
    lynched:p=>`${p.n} was voted out.`,
    dropped:p=>`${p.n} left the game.`,
    dayfx:p=>p.e==='holy'?(p.s?`${p.n} was killed by the holy water.`:`${p.n} died: the holy water fell on an innocent person.`):`${p.n} died.`,
    was:p=>{const x=pr(p.g);return `${cap(x.s)} ${x.was} ${ra(p.r)}.`},
    wasp:p=>`(was ${ra(p.r)})`,
    nodeath:()=>'Nobody died tonight.',
    nothing:()=>'Nothing happened.',
    saved:p=>`${p.n} is spared.`,
    spare:p=>{const f=RT(p.r)?.onLynch?.text;return f?f(p.n,p.g):`${p.n} survives the vote.`},
    tally:p=>`For: ${p.y||0}. Against: ${p.no||0}.${p.m?` Did not vote: ${p.m}.`:''}`,
    insp:p=>`${p.n} is ${ra(p.r)}.`,
    inspT:p=>`${p.n} ${{aldea:'is on the village team',lobos:"is on the werewolves' team",solo:`plays on ${pr(p.g).p} own`,neutral:`plays on ${pr(p.g).p} own`}[p.t]||'is a mystery'}.`,
    cmp:p=>p.same?`${p.a} and ${p.b} are on the same team.`:`${p.a} and ${p.b} are on different teams.`,
    blind:()=>'You could not see anything tonight.',
    chron:p=>chronOf(p.r,p,false),
    dchron:p=>chronOf(p.r,p,true),
    result:()=>'Result:',
    nowis:p=>{const x=pr(p.g);return `${cap(x.s)} ${x.is} now ${ra(p.r)}.`},
    deal:p=>`${p.n}: ${rn(p.r)}`,
    noact:p=>`${rn(p.r)}: did not act in time.`,
    blocked:p=>`${rn(p.r)}: was blocked tonight.`,
    idle:p=>`${rn(p.r)}: did nothing tonight.`,
    wheal:p=>`The Witch used the healing potion on ${andJoin(p.t)}.`,
    wkill:p=>`The Witch used the poison potion on ${andJoin(p.t)}.`,
    abite:p=>`The Alpha Wolf infected ${andJoin(p.t)}.`,
    pdouse:p=>`The Arsonist doused ${andJoin(p.t)} in gasoline.`,
    pignite:p=>`The Arsonist ignited ${andJoin(p.t)}.`,
    swapped:p=>`${p.a} and ${p.b} swapped roles.`,
    converted:p=>`${p.n} was attacked and became ${ra(p.r)}.`,
    guarded:p=>`${p.g} took the attack meant for ${p.n}.`,
    protected:p=>`${p.n} survived the attack thanks to protection.`,
    immune:p=>`${p.n} was attacked, but the attack did nothing.`,
    resisted:p=>`${p.n} resisted the attack.`,
    resnote:()=>'You were attacked tonight, but you resisted.',
    silenced:p=>`${p.n} lost ${pr(p.g).p} vote for today.`,
    silnote:()=>'You were silenced tonight: you cannot vote today.',
    frenzy:()=>'The Wolf Cub’s death enrages the pack: next night they will attack two victims.',
    charmed:p=>`${andJoin(p.t)} fell under the Pied Piper’s spell.`,
    charmnote:()=>'The Pied Piper’s music has charmed you.',
    shotlog:p=>`${p.n} shot ${p.t}.`,
    noshot:p=>`${p.n} did not shoot in time.`,
    votelog:p=>`Vote against ${p.t}: ${p.y||0} for, ${p.no||0} against${p.m?`, ${p.m} did not vote`:''}.${p.out?'':` ${cap(pr(p.g).s)} ${pr(p.g).was} spared.`}`,
    win:p=>winText(p.w),
    lconv:p=>`${p.n} became ${ra(p.r)} when ${pr(p.g).p} ${linkName(p.l)} died.`,
    lconvnote:p=>linkT(p.l)?.convertText||`Your ${linkName(p.l)} died. You are now ${ra(p.r)}.`,
    packnext:()=>'From next night on, you act with your new pack.',
    chose:p=>`You chose: ${optLabel(p.by,p.o)}. You are now ${ra(p.r)}.`,
    copied:p=>`You copied ${p.n}: you are now ${ra(p.r)}.`,
    swapnote:p=>`Your role changed. You are now ${ra(p.r)}.`,
    convnote:p=>`You were attacked and became ${ra(p.r)}.`,
    convpack:()=>'You act with your new pack from next night on.',
    mates:p=>`Your packmates: ${andJoin(p.t)||'none'}.`,
    h:p=>({deal:'Deal',night:`Night ${p.n}`,day:`Day ${p.n}`,end:'End'})[p.p]||'',
    vcall:p=>`${p.o} calls for a vote against ${p.t}. Does anyone second it?`,
    vopen:p=>`The vote against ${p.t} is open. Everyone, vote now.`,
    dtime:()=>'Debate time is over. It is time to vote or go to sleep.'
  }
};
/* Muestra un mensaje de la mesa en el idioma de este celular. */
export function M(x){
  if(x==null||x==='')return '';
  if(typeof x==='string')return x;
  if(typeof x!=='object')return String(x);
  if(x.k){const f=MSG[LANG][x.k];try{return f?f(x):''}catch(e){return ''}}
  return arr(x).map(M).filter(Boolean).join(' ');
}
/* El mismo mensaje armado en otro idioma (para los subtítulos de traducción), sin cambiar el idioma del celular. */
export function Min(x,l){
  if(l!=='es'&&l!=='en'||l===LANG)return M(x);
  const o=LANG;LANG=l;
  try{return M(x)}finally{LANG=o}
}
export const otherLang=()=>LANG==='en'?'es':'en';
/* Ejecuta f con otro idioma activo y lo restaura (para armar textos en los dos idiomas, como el resumen descargable). */
export function inLang(l,f){
  if(l!=='es'&&l!=='en'||l===LANG)return f();
  const o=LANG;LANG=l;
  try{return f()}finally{LANG=o}
}

/* ---------- Inglés: victorias y vínculos ---------- */
const WIN_EN={amantes:'The lovers win.',lobos:'The werewolves win.',aldea:'The village wins.'};
const LINKS_EN={
  love:{n:'lover',
    notice:"Cupid's arrows have found their targets. During the day, check your card: if you were chosen, it will show who you are in love with and what role they have.",
    deathText:n=>`${n} died of a broken heart.`},
  mentor:{n:'role model'},
  target:{n:'target',
    convertText:'Your target died before being voted out. You are now a Tanner: you win if the village votes you out.'}
};

/* ---------- Inglés: fichas de rol ----------
   Mismos campos de texto que en engine.js. art es el artículo que va antes del nombre en una frase ("a Werewolf", "the Seer"). */
const ROLES_EN={
  cupido:{n:'Cupid',abbr:'Cp',art:'',
    desc:'On the first night you link two players as lovers. If one dies, the other dies too.',
    how:"On the first night you choose two players (you can include yourself). They fall in love, but nobody wakes up: when your turn ends, the narrator tells everyone to check their card during the day. At dawn, each lover's card shows who they are in love with and what role that person has.",
    cases:['If one lover dies, for any reason, the other dies of a broken heart at the same moment.','If you pair a villager with a werewolf, each one keeps playing for their own team, but they also have a win of their own: if they are the last two players alive, the lovers win and everyone else loses.','Lovers on the same team can also win with their team in the normal way.','You win with the village, even if the lovers are on another team (unless you chose yourself).','You only act on the first night; after that you are a regular villager.'],
    night:{call:'Cupid',ask:'Choose the two lovers.',lines:['An arrow cuts through the night air.','Love also wakes up at night.'],chron:t=>`Cupid made ${t} lovers.`}},
  nino:{n:'Troublemaker',abbr:'Tm',
    desc:'Once per game, at night, you can swap the roles of two players. They get a private message at dawn.',
    how:'Once in the whole game, at night, you choose two players (not yourself) and swap their cards. The swap happens at dawn and each of them gets a private message with their new role.',
    cases:['You can tap “Do nothing” and save your power for another night.',"The swap happens before the attacks: if you swap the werewolves' victim with someone else, the attack still hits the same person, but now with their new role.",'Whoever gets a werewolf card joins the pack and sees their packmates; whoever loses it leaves the pack.','One-use powers go with the card: if you swap a Priest who already used the holy water, the new Priest cannot use it either.','It does not change links: lovers stay lovers.'],
    night:{call:'Troublemaker',ask:'Choose two players to swap their roles.',lines:['Small, mischievous footsteps run through the village.','Someone is in the mood for a little trouble.'],chron:t=>`The Troublemaker chose to swap ${t}.`}},
  lobo:{n:'Werewolf',abbr:'W',art:'a',
    desc:'Every night, together with the other werewolves, you choose who to devour.',
    how:"Every night the pack wakes up and votes on their phones for who to attack. Each werewolf sees their packmates' choices live and can change their vote.",
    cases:['If everyone agrees, the attack is decided instantly. If not, they have 25 more seconds; then the option with the most votes wins, and a tie is decided at random.','Werewolves cannot attack each other.','The attack can fail: the Doctor or the Witch can save the victim, the Bodyguard can die in their place, the Elder survives the first attack and the Serial Killer is immune.','If they attack the Cursed, that player does not die: they become a werewolf and hunt with the pack from the next night.','They win when their team (including the Minion) is at least half of the living players and no Serial Killer is alive.'],
    night:{call:'Werewolves',ask:'Agree and vote on who to devour.',lines:['The werewolves smell blood tonight.','Howls can be heard in the distance.','Yellow eyes shine in the darkness.','Something is moving between the trees.'],
      killText:n=>`${n} was devoured by the werewolves.`,chron:t=>`The werewolves chose to attack ${t}.`}},
  doctor:{n:'Doctor',abbr:'Dr',
    desc:"Every night you protect one player from the werewolves' attack.",
    how:'Every night you choose one player (it can be you) to protect.',
    cases:["If that player is attacked that night, they survive. It protects from any night attack: werewolves, the Serial Killer and the Witch's poison.","With the rule “The Doctor can't repeat a target” turned on, you cannot protect the same person two nights in a row.","It does not protect from what happens during the day (votes, holy water, the Hunter's shot) or from dying of a broken heart."],
    night:{call:'Doctor',ask:'Choose who to protect.',lines:['The medical bag opens in silence.','Someone prepares bandages in the dark.','There is a life that can be saved tonight.'],chron:t=>`The Doctor protected ${t}.`}},
  vidente:{n:'Seer',abbr:'S',
    desc:'Every night you discover the exact role of one player.',
    how:'Every night you choose a player (not yourself) and see their exact role for a few seconds.',
    cases:['You see the Minion as a Villager.','You see the role the person has at that moment: if the Troublemaker swaps them that same night, the swap has not happened yet.','If the Doppelganger copied someone, you see them with the copied role.'],
    night:{call:'Seer',ask:'Choose who to investigate.',lines:['The crystal ball begins to glow.','The cards of fate are waiting.',"A faint light turns on in the Seer's window."],chron:t=>`The Seer investigated ${t}.`}},
  cazador:{n:'Hunter',abbr:'H',
    desc:'If you die, for any reason, you choose who to take with you.',
    how:'When you die, for any reason (werewolves, a vote, holy water, love or another attack), you choose on your phone who to take with you.',
    cases:['You have a time limit to choose; if you do not choose in time, you do not shoot.','No protection stops your shot.','If your shot kills a lover, the other lover dies of a broken heart.']},
  cura:{n:'Priest',abbr:'Pr',
    desc:'Once, during the day, you can throw holy water on someone: if they are a werewolf, they die; if not, you die.',
    how:'Once per game, during the day, you throw holy water on someone from your card.',
    cases:['If they are in the pack (Werewolf or Wolf Seer), that person dies.','If not, you die. That includes the Minion and the Serial Killer: they play against the village, but they are not werewolves.','It happens immediately, even if a vote is in progress.'],
    day:{label:'Throw holy water (only once)',ask:'On whom? If they are not a werewolf, you will die.',chron:t=>`The Priest threw holy water on ${t}.`}},
  humano:{n:'Cursed',abbr:'Cu',
    desc:'You are on the village team. If the werewolves attack you, you do not die: you secretly become a werewolf and act with them from the next night.',
    how:'You start in the village and have no powers.',
    cases:['If the werewolves attack you at night, you do not die: you secretly become a Werewolf, get a message with your packmates and hunt with the pack from the next night.','If someone protects you that night (Doctor, Witch), the attack does not reach you and you stay human.',"Other attacks (Serial Killer, the Witch's poison) kill you like anyone else.",'Until you are turned, the Seer sees you as the Cursed.']},
  alcalde:{n:'Mayor',abbr:'My',
    desc:'Your day vote counts twice.',
    how:'Your vote in the day votes counts twice.',
    cases:['Your role is secret, but the vote numbers can give you away (for example, “for: 3” with two voters).','To vote someone out, you need more than half of the total votes of the living players, counting your double vote.']},
  tonto:{n:'Village Idiot',abbr:'VI',
    desc:'The first time you are voted out you survive: your role is revealed and you lose your vote.',
    how:'The first time the village votes you out, you do not die.',
    cases:['Your role is revealed: everyone sees it next to your name.','You lose your vote for the rest of the game, but you can still call and second votes.','If you are voted out again, you die.','At night you die like anyone else.'],
    onLynch:{text:(n,g)=>{const x=pr(g);return `At the last moment the village takes pity on ${n}: ${x.s} survive${x.es}, but ${x.s} can no longer vote.`}}},
  anciano:{n:'Elder',abbr:'El',
    desc:'You survive the first werewolf attack. The second one kills you.',
    how:'You survive the first night attack; the second one kills you.',
    cases:["Attacks from any night killer count: werewolves, the Serial Killer and the Witch's poison.",'If someone protects you that night, the attack does not count.','When you survive an attack, you get a private message.','In a vote or during the day you die like anyone else.']},
  guardaespaldas:{n:'Bodyguard',abbr:'Bg',
    desc:'Every night you choose someone to guard. If the werewolves attack them, you die in their place.',
    how:'Every night you choose another player to guard (you cannot guard yourself).',
    cases:['If the person you guard is attacked that night, you die in their place and that person survives.','If the Doctor protects you that same night, nobody dies.','You can guard the same person several nights in a row.','You do not protect from what happens during the day or from dying of a broken heart.'],
    night:{call:'Bodyguard',ask:'Choose who to guard tonight.',lines:['Someone keeps watch in the dark.','Firm footsteps walk through the village.'],chron:t=>`The Bodyguard guarded ${t}.`}},
  aprendiz:{n:'Apprentice Seer',abbr:'AS',
    desc:"Every night you discover a player's team, but not their exact role.",
    how:"Every night you investigate someone and discover only their team: “is on the village team”, “is on the werewolves' team” or “plays on their own”.",
    cases:['You see the Minion as part of the village.','The Serial Killer and the Tanner appear as “plays on their own”.'],
    night:{call:'Apprentice Seer',ask:'Choose who to investigate.',lines:['An apprentice turns the pages of a book of omens.',"A candle flickers in the apprentice's window."],chron:t=>`The Apprentice Seer investigated ${t}.`}},
  bruja:{n:'Witch',abbr:'Wi',
    desc:"You have two one-use potions: the healing potion saves the werewolves' victim (whom you see that night) and the poison kills whoever you choose. One potion per night.",
    how:'You wake up after the werewolves and see who they attacked. You have two potions, and you can use each one only once per game.',
    cases:["Healing potion: protects the werewolves' victim from any attack that night.",'Poison potion: kills the player you choose (not yourself).','You can only use one potion per night.','The Doctor and the Bodyguard stop your poison like any other attack, and for the Elder it counts as an attack.','When you have used both potions, the narrator keeps calling you anyway, so nothing is given away.'],
    night:{call:'Witch',ask:'Choose a potion or use none.',lines:['A cauldron bubbles in the house in the woods.','It smells of herbs and secrets.'],
      killText:n=>`${n} was poisoned.`,chron:t=>`The Witch acted on ${t}.`}},
  medium:{n:'Medium',abbr:'M',
    desc:'Every night you talk to a dead player and discover what role they had.',
    how:'Every night you choose a dead player and discover what role they had when they died.',
    cases:['If nobody has died yet, tap “Continue”.',"With the rule “Reveal each eliminated player's role” turned on, your power is less useful: it is better not to combine them."],
    night:{call:'Medium',ask:'Choose which dead player to consult.',lines:['The candles flicker: the dead want to speak.','A whisper comes from the cemetery.'],chron:t=>`The Medium consulted ${t}.`}},
  detective:{n:'Detective',abbr:'Dt',
    desc:'Every night you choose two players and discover if they are on the same team.',
    how:'Every night you choose two players (not yourself) and discover if they are on the same team.',
    cases:['You do not learn which team they are on, only whether they match.','You consider the Minion part of the village.','The Serial Killer and the Tanner do not share a team with anyone.'],
    night:{call:'Detective',ask:'Choose two players to compare.',lines:['Someone reviews their notes by the light of a lantern.','A magnifying glass shines in the dark.'],chron:t=>`The Detective compared ${t}.`}},
  mason:{n:'Mason',abbr:'Ms',art:'a',
    desc:'From the start you know who else has your same role. Up to 3 can play.',
    how:'You have no night powers, but from the start your card shows who else is a Mason.',
    cases:['Up to 3 Masons can play in the same game. It is best to include at least 2; if you play alone, you are just a regular villager.','You know for sure that your fellow Masons started on the village team.','If the Troublemaker swaps a Mason, the player who gets the card sees the other Masons and the one who loses it stops seeing them.']},
  tabernero:{n:'Tavern Keeper',abbr:'TK',
    desc:'Every night you choose someone and cancel their night action. You cannot repeat a target.',
    how:'Every night you choose another player to distract at the tavern and cancel their night action.',
    cases:['If you block a role that investigates (Seer, Apprentice, Detective, Medium or Wolf Seer), they see nothing that night.','If you block a lone killer or the last living werewolf, their attack is cancelled. If there are several werewolves, the attack is only stopped if all the werewolves who voted were blocked.','You cannot choose the same person two nights in a row.','You act after first-night setup roles (Doppelganger, Wolf Dog, Wild Child and Cupid), so you do not block them.'],
    night:{call:'Tavern Keeper',ask:'Choose who to distract tonight.',lines:['The tavern lights are still on.','Someone buys a round at midnight.'],chron:t=>`The Tavern Keeper blocked ${t}.`}},
  esbirro:{n:'Minion',abbr:'Mn',
    desc:'You know who the werewolves are and you win with them, but you are not a werewolf: you do not attack at night and investigations see you as a villager.',
    how:'You play for the werewolves: from the start your card shows who they are, and you win if they win.',
    cases:['You are not a werewolf: you do not wake up with the pack, you do not attack, and the werewolves do not know who you are.','Investigations see you as a Villager and as part of the village.','Holy water does not kill you: if it is thrown on you, the Priest dies.',"You count toward the werewolves' majority, but if all the werewolves die, the village wins even if you are still alive."]},
  lobo_vidente:{n:'Wolf Seer',abbr:'WS',
    desc:"You attack with the pack and, every night, you also discover a player's role.",
    how:"You are one more werewolf: you attack with the pack. Also, every night you have your own turn to discover someone's exact role.",
    cases:['You cannot investigate your packmates.','The Seer sees you as the Wolf Seer.','Holy water kills you, like any werewolf.'],
    night:{call:'Wolf Seer',ask:'Choose who to investigate.',lines:["A werewolf's eyes see beyond the darkness."],chron:t=>`The Wolf Seer investigated ${t}.`}},
  silenciador:{n:'Silencer',abbr:'Sl',
    desc:'You play for the werewolves and every night you take away one player’s vote for the next day.',
    how:'You play for the werewolves and you know who they are. Every night you choose a player to lose their vote during the next day.',
    cases:['The silenced player gets a private message at dawn and cannot vote during that day (they get their vote back at nightfall).','You cannot silence the same person two nights in a row.','You are not part of the pack: you do not attack with the werewolves, holy water does not kill you, and if all the werewolves die the village still wins.'],
    night:{call:'Silencer',ask:'Choose who will lose their vote tomorrow.',lines:['A finger rests on lips in the dark.','Someone will lose their voice at dawn.'],chron:t=>`The Silencer took away ${t}'s vote.`}},
  lobo_cachorro:{n:'Wolf Cub',abbr:'Wb',art:'a',
    desc:'You attack with the pack. If you die, the next night the werewolves devour two victims.',
    how:'You are one more werewolf: you attack with the pack every night. If you die, the next night the werewolves attack two victims.',
    cases:['Your death enrages the pack no matter how you die (vote, holy water, shot, love or night attack).','The night after your death, the werewolves choose two different players (if only one valid target remains, they choose one).','Holy water kills you and the Seer sees you as the Wolf Cub.']},
  lobo_alfa:{n:'Alpha Wolf',abbr:'AW',
    desc:'You attack with the pack and, once per game, you can convert the pack’s victim into a werewolf.',
    how:'You are one more werewolf: you attack with the pack every night. Also, once per game you can infect the pack’s victim: instead of dying, they secretly become a Werewolf.',
    cases:['You wake up right after the pack and decide whether to infect their victim tonight or save your power.','If the Doctor protects the victim or the Bodyguard guards them, the infection fails. It also does not affect the Serial Killer.','The converted player gets a private message at dawn and hunts with the pack from the next night.','Holy water kills you and the Seer sees you as the Alpha Wolf.'],
    night:{call:'Alpha Wolf',ask:'You can infect the pack’s victim tonight.',lines:['A deep growl echoes among the trees.','The pack leader stalks in silence.'],chron:t=>`The Alpha Wolf infected ${t}.`}},
  asesino:{n:'Serial Killer',abbr:'SK',
    desc:'You play alone. Every night you kill someone, and you win if you are the last one standing (or with only one rival). Werewolves cannot kill you.',
    how:'You play alone. Every night you choose a victim.',
    cases:['Werewolves cannot kill you: their attack does nothing to you.','The Doctor, the Witch and the Bodyguard can stop your attack.',"You can die in a vote, by the Witch's poison or by the Hunter's shot. Holy water does not affect you: the Priest dies.",'While you are alive, neither the village nor the werewolves can win.','You win if you are alive together with only one other player (or alone).'],
    win:{text:'The serial killer wins.'},
    night:{call:'Serial Killer',ask:'Choose your victim.',lines:['A knife shines under the moon.','Someone walks alone through the village, and not for a stroll.'],
      killText:n=>`${n} was murdered.`,chron:t=>`The Serial Killer chose ${t}.`}},
  piromano:{n:'Arsonist',abbr:'Ar',
    desc:'You play alone. Every night you douse someone in gasoline or ignite all doused players at once.',
    how:'You play alone. Every night you can douse a player in gasoline or ignite to eliminate all doused players at once.',
    cases:['Doused players receive no warning.','You can ignite on any night when at least one living player is doused.','The Doctor, the Bodyguard and the Elder can stop the fire like any night attack.','While you are alive, neither the village nor the werewolves can win. You win if you are the last one standing (or with only one rival).'],
    win:{text:'The arsonist wins.'},
    night:{call:'Arsonist',ask:'Choose who to douse in gasoline, or ignite all doused players.',lines:['The smell of gasoline lingers in the dark.','A spark flickers between the houses.'],
      killText:n=>`${n} died in the Arsonist’s fire.`,chron:t=>`The Arsonist acted on ${t}.`}},
  flautista:{n:'Pied Piper',abbr:'PP',
    desc:'You play alone. Every night you charm two players, and you win when every other living player is charmed.',
    how:'You play alone. Every night you charm up to two living players with your music. You win when all other living players are charmed.',
    cases:['If only one uncharmed living player remains, you choose just that one.','Charmed players get a private message at dawn, but do not know who the Pied Piper is.','You are not immune to werewolves or other attacks, and while you live neither the village nor the werewolves can win.','If the Tavern Keeper blocks you that night, you charm nobody.'],
    win:{text:'The pied piper wins: the whole village dances to their tune.'},
    night:{call:'Pied Piper',ask:'Choose two players to charm.',lines:['A hypnotic melody floats between the houses.','The sound of a flute drifts through the night.'],
      chron:t=>`The Pied Piper charmed ${t}.`}},
  curtidor:{n:'Tanner',abbr:'Tn',
    desc:'You are tired of village life: you win only if you are voted out. If that happens, the game ends and everyone else loses.',
    how:'You play your own game: you win only if the village votes you out.',
    cases:['If that happens, the game ends at that moment and everyone else loses.',"If you die another way (at night, by the Hunter's shot, of a broken heart), you do not win.",'While you are alive, you do not stop the village or the werewolves from winning.','Investigations show you as “plays on their own”.'],
    win:{text:'The tanner wins: getting voted out was the plan all along.'}},
  verdugo:{n:'Executioner',abbr:'Ex',
    desc:'You receive a secret target at the start: you win immediately if the village votes them out.',
    how:'At the start of the game you receive a secret target on your card. You win immediately if you get the village to vote your target out.',
    cases:['Your target does not know you are after them.','If your target dies any other way (at night, by shot, holy water or love), you become a Tanner: you will win only if the village votes you out.','While you are alive, you do not stop the village or the werewolves from winning.','Investigations show you as “plays on their own”.'],
    win:{text:'The executioner wins: they got the village to vote out their target.'}},
  perro:{n:'Wolf Dog',abbr:'WD',
    desc:'On the first night you choose your side: you stay a villager or you join the werewolves as one more Werewolf.',
    how:'On the first night, before anyone else, you choose which side to play on.',
    cases:['Stay with the village: you become a Villager.','Join the werewolves: you become a Werewolf and hunt with the pack that same night.','If you do not choose in time, you stay with the village, with no powers.','Nobody else finds out what you chose.'],
    night:{call:'Wolf Dog',ask:'Choose which side you will play on.',options:['Stay with the village','Join the werewolves'],
      lines:['A dog howls, not knowing if it is a dog or a wolf.'],chron:t=>`The Wolf Dog chose: ${t}.`}},
  doble:{n:'Doppelganger',abbr:'Dg',
    desc:'On the first night you choose someone and copy their role: from then on you are that role, with its team and its powers.',
    how:'On the first night, before anyone else, you choose another player and copy their role.',
    cases:['From then on you are exactly that role, with its team and its powers. The copied person does not find out.','If you copy a werewolf, you join the pack and attack that same night.','If you copy a first-night role that has not acted yet (like Cupid), you also use it that night.',"One-use powers are shared with the original: if one of you uses the Troublemaker's or the Priest's power, the other can no longer use it.",'If you do not choose in time, you stay a Doppelganger, with no powers, and play with the village.'],
    night:{call:'Doppelganger',ask:'Choose who to copy.',lines:['A mirror reflects a face that is not its own.'],chron:t=>`The Doppelganger copied ${t}.`}},
  nino_salvaje:{n:'Wild Child',abbr:'WC',
    desc:'On the first night you choose a role model. While they live you are on the village team; if they die, you become a Werewolf.',
    how:'You start in the village. On the first night you choose another player as your role model. If that person dies, you become a Werewolf.',
    cases:['While your role model is alive, you play for the village and have no night powers.','If your role model dies (at night, by vote, by shot or by holy water), you secretly become a Werewolf, get a message and hunt with the pack from the next night.','Your role model does not know you chose them.','If you do not choose in time on the first night, you stay in the village for the whole game.'],
    night:{call:'Wild Child',ask:'Choose your role model.',lines:['A child watches the village from the shadows.','Someone is looking for a role model tonight.'],chron:t=>`The Wild Child chose ${t} as their role model.`}},
  aldeano:{n:'Villager',abbr:'V',art:'a',
    desc:'You have no powers. Your weapon is your vote.',
    how:'You have no night powers. Your strength is in the debate and in your vote.',
    cases:['You win with the village: when no werewolf and no Serial Killer is left alive.']}
};

/* ---------- Inglés: textos de pantalla (clave = el texto en español) ---------- */
const EN={
  /* General */
  'Sin conexión.':'No connection.','Reconectando… No cierres la app.':'Reconnecting… Do not close the app.',
  'Sonido ambiente':'Ambient sound','Idioma':'Language','Terminó la partida.':'The game is over.',
  'Conectando…':'Connecting…','No se pudo conectar con el servidor. Revisá tu conexión e intentá de nuevo.':'Could not connect to the server. Check your connection and try again.',
  'Reintentar':'Try again','Reconectando con tu sala…':'Reconnecting to your room…','Cancelar y volver al inicio':'Cancel and go back home',
  'Sala {c}':'Room {c}','La sala sigue abierta. Tocá el botón para retomar la narración.':'The room is still open. Tap the button to resume the narration.',
  'Reanudar narración':'Resume narration','Cerrar la sala':'Close the room','Cerrar sala':'Close room','Salir':'Leave',
  '¿Cerrar la sala para todos los jugadores?':'Close the room for all players?','¿Salir de la sala?':'Leave the room?',
  'La mesa cerró la sala.':'The host closed the room.','La mesa te sacó de la sala.':'The host removed you from the room.',
  'En espera':'Waiting','Reparto':'Deal','Noche {n}':'Night {n}','Día {n}':'Day {n}','Final':'End',
  'Entendido':'Got it','Cancelar':'Cancel','Guardar':'Save','Continuar':'Continue','Listo':'Done','Nadie':'Nobody','Vos':'You',
  'Ver reglas':'See rules','Ver reglas completas':'See full rules','bot':'bot','eliminado':'eliminated',
  /* Inicio */
  'Narrador automático de Hombres Lobo':'Automatic Werewolf narrator','Crear una mesa':'Host a game','Este dispositivo narra la partida y gestiona la sala.':'This device narrates the game and manages the room.',
  'Modo simulación':'Simulation mode','Unirme a una sala':'Join a room','Pedile el código a quien tenga la mesa.':'Ask the host for the room code.',
  'Código de sala':'Room code','4 letras':'4 letters','Tu nombre':'Your name','Cómo te van a llamar':'What should we call you?',
  'Entrar a la sala':'Join the room','o':'or','Crear sala en este dispositivo':'Create a room on this device','(mesa)':'(host)',
  'No se pudo crear la sala. Revisá tu conexión.':'Could not create the room. Check your connection.',
  'Escribí el código de 4 letras y tu nombre.':'Type the 4-letter code and your name.','No existe esa sala.':'That room does not exist.',
  'Esa partida ya empezó. Solo se puede volver a entrar desde el mismo celular y navegador con el que se jugaba.':'That game has already started. You can only rejoin from the same phone and browser you were playing on.',
  'Ese nombre ya está en la sala. Elegí otro.':'That name is already in the room. Choose another one.',
  'No se pudo entrar a la sala. Revisá el código y tu conexión.':'Could not join the room. Check the code and your connection.',
  'Instalar como app':'Install as an app','Para instalarla como app: tocá Compartir y después “Agregar a inicio”.':'To install it as an app: tap Share and then “Add to Home Screen”.',
  /* Trato: jugador o jugadora */
  'El narrador me nombra como':'The narrator refers to me as','Jugador':'He / him','Jugadora':'She / her',
  'Cómo te nombra el narrador':'How the narrator refers to you','¿Qué cambia?':'What does this change?','Jugador o jugadora':'He or she',
  'Elegí si querés que el narrador y la app te traten como jugador o como jugadora durante la partida.':'Choose whether the narrator and the app should refer to you as he or she during the game.',
  'En español cambia la terminación de algunas palabras y el nombre del rol: «Luján fue eliminada», «Fuiste eliminada», «Estás enamorada de…», «Luján era Cazadora».':'In Spanish, it changes the ending of some words and the role name: “Luján fue eliminada” instead of “eliminado”, “Luján era Cazadora” instead of “Cazador”.',
  'En inglés cambia el pronombre: «She was the Hunter. She has 30 seconds to choose…» en lugar de «They were…».':'In English, it changes the pronoun: “She was the Hunter. She has 30 seconds to choose…” instead of “They were…”.',
  'Si no elegís ninguno, en español se usa la forma masculina y en inglés, «they».':'If you choose neither, Spanish uses the masculine form and English uses “they”.',
  'Solo cambia cómo se narra: no afecta tu rol ni el juego. Lo podés cambiar en la sala de espera, antes de que empiece la partida.':'It only changes the narration: it does not affect your role or the game. You can change it in the waiting room, before the game starts.',
  'Fuiste eliminada':'You were eliminated','Estás eliminada':'You are eliminated','eliminada':'eliminated','{n} fue eliminada':'{n} was voted out',
  'Cupido te flechó: estás enamorada de <b>{n}</b>.':"Cupid's arrow hit you: you are in love with <b>{n}</b>.",
  'Protegido por reCAPTCHA de Google:':'Protected by Google reCAPTCHA:','Privacidad':'Privacy','Condiciones':'Terms',
  'Vista para el proyector':'Projector view','Abrir la vista para el proyector':'Open the projector view',
  'Pantalla completa':'Fullscreen','Salir de pantalla completa':'Exit fullscreen','Achicar texto':'Smaller text','Agrandar texto':'Larger text',
  'Frases para el debate':'Debate phrases',
  'Sospecho de… porque…':'I suspect… because…',
  'Confío en… porque…':'I trust… because…',
  'No soy lobo, soy de la aldea.':'I am not a werewolf, I am on the village team.',
  '¿Por qué votaste a favor / en contra?':'Why did you vote for / against?',
  'Secundo la votación contra…':'I second the vote against…',
  'Todavía no tenemos pruebas suficientes.':'We do not have enough evidence yet.',
  '¿Alguien tiene información de esta noche?':'Does anyone have information from tonight?',
  'Por mí podemos pasar a la noche.':'I am ready to go to sleep.',
  'Solo muestra la partida, sin controles ni roles secretos. Abrila en la computadora conectada al proyector.':'It only shows the game, with no controls or secret roles. Open it on the computer connected to the projector.',
  'Entren con el QR o con este código.':'Join with the QR code or with this code.',
  'Descargar resumen':'Download summary','Resumen de la partida':'Game summary','Jugadores y roles':'Players and roles',
  'Rol':'Role','Bando':'Team','Final de la partida':'End of the game','Sobrevivió':'Survived',
  '{n} jugadores':'{n} players','Hecho con Auto-Werewolf':'Made with Auto-Werewolf',
  /* Cambiar nombre */
  'Cambiar mi nombre':'Change my name','Así te van a ver la mesa y los demás jugadores.':'This is how the host and the other players will see you.',
  'Nuevo nombre':'New name','Escribí un nombre.':'Type a name.',
  'La partida ya empezó: el nombre se puede cambiar solo en la sala de espera.':'The game has already started: you can only change your name in the waiting room.',
  'No se pudo guardar. Revisá tu conexión.':'Could not save. Check your connection.',
  /* Reglas de un rol */
  'Bando: {t}':'Team: {t}','Cómo juega':'How it plays','Casos especiales':'Special cases',
  /* Lobby de la mesa */
  'Código de la sala':'Room code','Cada jugador entra desde su celular con este código.':'Each player joins from their phone with this code.',
  'Jugadores':'Players','Simulación':'Simulation','prueba':'test','simulación':'simulation',
  'Los bots juegan solos y eligen al azar. Podés mezclarlos con jugadores reales.':'Bots play by themselves and choose at random. You can mix them with real players.',
  'Agregar 1 bot':'Add 1 bot','Agregar 5 bots':'Add 5 bots','Narración rápida':'Fast narration','Sin voz y con pausas mínimas.':'No voice and minimal pauses.',
  'Autojuego':'Autoplay','Los bots votan y la mesa pasa a la noche sola.':'Bots vote and the host moves to the night automatically.',
  'Narrador':'Narrator','Voz':'Voice','Probar voz':'Test voice',
  'Sonido':'Sound','Música ambiental':'Ambient music','Efectos de sonido':'Sound effects','Probar efecto':'Test effect',
  'Sonidos listos ({a}/{b})':'Sounds ready ({a}/{b})','Cargando sonidos ({a}/{b})…':'Loading sounds ({a}/{b})…','Algunos sonidos no cargaron ({a}/{b})':'Some sounds failed to load ({a}/{b})','Los sonidos se cargan al abrir o probar el audio.':'Sounds load when you open or test audio.',
  'La mesa narra en el idioma elegido en este dispositivo. Cada jugador puede elegir el suyo en su celular.':'The host narrates in the language chosen on this device. Each player can choose their own on their phone.',
  'No hay voces en español en este dispositivo':'There are no Spanish voices on this device',
  'No hay voces en inglés en este dispositivo':'There are no English voices on this device',
  'Voz neural detectada: suena natural.':'Neural voice detected: it sounds natural.',
  'Esta voz es del sistema y puede sonar robótica. Para la más natural, usá Microsoft Edge en una computadora: trae voces neurales gratuitas, incluso en español de Paraguay.':'This is a system voice and it may sound robotic. For the most natural one, use Microsoft Edge on a computer: it includes free neural voices in English.',
  'Reglas de la partida':'Game rules','Opciones':'Options','Tiempos':'Timers','1 activa':'1 on','{n} activas':'{n} on','El Doctor no repite objetivo':"The Doctor can't repeat a target",
  'No puede proteger a la misma persona dos noches seguidas.':'They cannot protect the same person two nights in a row.',
  'Revelar el rol de cada eliminado':"Reveal each eliminated player's role",'Al morir, todos ven qué carta tenía.':'When someone dies, everyone sees their card.',
  'Votación a la vista':'Open voting','Se ve en vivo quién vota a favor y quién en contra.':'Everyone sees live who votes for and who votes against.',
  'Tiempo por turno nocturno':'Time per night turn','Sin límite':'No limit','Si alguien no actúa a tiempo, su turno se omite.':'If someone does not act in time, their turn is skipped.',
  'Tiempo para votar':'Voting time','Si se acaba el tiempo, la votación se cierra con los votos actuales.':'When time runs out, the vote closes with the current votes.',
  'Tiempo para secundar':'Time to second','Si nadie secunda un pedido de votación a tiempo, se cancela solo.':'If nobody seconds a vote request in time, it cancels automatically.',
  'Temporizador de debate':'Debate timer','Avisa cuando se acaba el tiempo; no corta el debate.':'It announces when time is up; it does not stop the debate.',
  'Minutos por día':'Minutes per day','{n} s':'{n} s','{n} min':'{n} min','Menos':'Less','Más':'More',
  'Iniciar partida':'Start game','Sacar a {n}':'Remove {n}','¿Sacar a {n} de la sala?':'Remove {n} from the room?',
  'Todavía no entró nadie. Compartí el código.':'Nobody has joined yet. Share the code.',
  /* Selector de roles */
  'Roles':'Roles','Aldea':'Village','Lobos':'Werewolves','Bando propio o variable':'Own or changing team',
  'Lobos comunes':'Regular werewolves','Un lobo menos':'One werewolf less','Un lobo más':'One werewolf more',
  'Incluido':'Included','Agregar':'Add','incluido':'included','agregar':'add',
  'Quitar una copia de {n}':'Remove one copy of {n}','Sumar una copia de {n}':'Add one copy of {n}',
  'Los lugares que sobran se completan con':'Remaining spots are filled with','Aldeanos':'Villagers',
  '{n} elegido':'{n} chosen','{n} elegidos':'{n} chosen',
  /* Partida: mesa */
  'Repartiendo roles':'Dealing roles','Cada jugador mira su carta en su celular y confirma.':'Each player looks at their card on their phone and confirms.',
  'Listos':'Ready','{r} de {n}':'{r} of {n}','Faltan confirmar':'Waiting for','Sin conexión':'Offline',
  'Pausar':'Pause','Reanudar':'Resume','Partida en pausa':'Game paused','En pausa':'Paused','La mesa pausó la partida.':'The host paused the game.',
  'Historial de la partida':'Game history','Quedan {s} s':'{s} s left',
  'Retirar a {n} por abandono':'Remove {n} (disconnected)',
  '¿Retirar a {n} de la partida por abandono? Quedará eliminado.':'Remove {n} from the game as abandoned? They will be eliminated.',
  '¿Retirar a {n} de la partida por abandono? Quedará eliminada.':'Remove {n} from the game as abandoned? They will be eliminated.',
  'Si no vuelven, su turno se omite al terminar el tiempo.':'If they do not come back, their turn is skipped when time runs out.',
  'Si no vuelven, la partida espera.':'If they do not come back, the game waits.',
  'Saltar este turno':'Skip this turn','Tiempo de debate':'Debate time','Pedido de votación':'Vote request','Votación en curso':'Vote in progress',
  'Votación contra {n}':'Vote against {n}','Abierta por {n}.':'Called by {n}.','Esperando quién la secunde.':'Waiting for someone to second it.',
  'Votos: {a} de {b}.':'Votes: {a} of {b}.','Sin conexión: {n} (no se los espera).':'Offline: {n} (not waiting for them).',
  'Cerrar votación con los votos actuales':'Close the vote with the current votes','Cancelar votación':'Cancel vote',
  '¿Cerrar la votación? Quien no votó cuenta como no a favor.':'Close the vote? Anyone who did not vote counts as not in favor.',
  'Saltar disparo':'Skip shot','Ir a dormir':'Go to sleep','Siguen en pie':'Still standing','Sospechas de la noche':'Night suspicions',
  'Quieren ir a dormir: {a} de {b}':'Ready to sleep: {a} of {b}',
  'Quiero pasar a la noche':'Ready to sleep','Listo para dormir':'Ready to sleep ✓','Lista para dormir':'Ready to sleep ✓',
  'Vibración':'Vibration','Vibrar al amanecer y al abrirse una votación':'Vibrate at dawn and when a vote opens',
  'Lo que marcó el pueblo con los ojos cerrados: {s}':'What the village marked with their eyes closed: {s}',
  'Revancha':'Rematch','(mismos jugadores)':'(same players)','¡Tiempo!':'Time!',
  'Esta noche cayeron':'Tonight we lost','Esta noche cayó':'Tonight we lost',
  'Mostrar debajo la traducción al {l}':'Show the {l} translation underneath','inglés':'English','español':'Spanish',
  'Velocidad de la voz':'Voice speed','Más lenta ayuda a quienes están aprendiendo el idioma.':'Slower helps people who are learning the language.',
  'Muy lenta':'Very slow','Lenta':'Slow','Un poco lenta':'A bit slow','Normal':'Normal','Un poco rápida':'A bit fast','Rápida':'Fast',
  'Repetir lo último que dijo el narrador':'Repeat what the narrator just said',
  'Código QR para entrar a la sala':'QR code to join the room',
  'Cada jugador escanea el QR con la cámara del celular, o entra con este código.':'Each player scans the QR code with their phone camera, or joins with this code.',
  'Además cayeron':'We also lost','Además cayó':'We also lost','Último disparo':'One last shot',
  'Roles de la partida':'Roles in this game','Roles en juego':'Roles in play','Eliminados':'Eliminated','Crónica de la partida':'Game chronicle',
  'Vista de prueba':'Test view',
  /* Votación */
  'Resultado de la votación':'Vote result','A favor':'For','En contra':'Against','Sin votar':'Did not vote',
  '{n} fue eliminado':'{n} was voted out','{n} se salva':'{n} is spared',
  /* Partida: jugador */
  'Ocultar roles en juego':'Hide roles in play','Ver roles en juego':'Show roles in play',
  'Cupido te flechó: estás enamorado de <b>{n}</b>.':"Cupid's arrow hit you: you are in love with <b>{n}</b>.",
  'Tu {l} es <b>{n}</b>.':'Your {l} is <b>{n}</b>.','Su rol: <b>{r}</b>.':'Their role: <b>{r}</b>.',
  'Mi carta':'My card','Tocala para verla. Se oculta sola.':'Tap it to see it. It hides by itself.','Novedad en tu carta':'Update on your card',
  'Tus compañeros: <b>{n}</b>':'Your packmates: <b>{n}</b>','Comparten tu rol: <b>{n}</b>':'They share your role: <b>{n}</b>',
  'Los lobos son: <b>{n}</b>':'The werewolves are: <b>{n}</b>',
  'Encantados: <b>{n}</b>':'Charmed: <b>{n}</b>',
  'Estás encantado por el Flautista.':'You are charmed by the Pied Piper.',
  'Estás encantada por el Flautista.':'You are charmed by the Pied Piper.',
  'Esta noche atacan a <b>dos víctimas</b> por la muerte del Lobo cachorro.':'Tonight you attack <b>two victims</b> for the Wolf Cub’s death.',
  'Poción de vida: <b>{a}</b> · Poción de muerte: <b>{b}</b>':'Healing potion: <b>{a}</b> · Poison potion: <b>{b}</b>',
  'usada':'used','disponible':'available','Tu rol':'Your role','Ocultar carta':'Hide card',
  'Hola, {n}':'Hi, {n}','Ya estás en la sala. La partida empieza cuando la mesa la inicie.':'You are in the room. The game starts when the host starts it.',
  'En la sala':'In the room','Tu carta':'Your card','Mirala sin que nadie vea tu pantalla.':'Look at it without anyone seeing your screen.',
  'Listo. Esperando a los demás…':'Done. Waiting for the others…','Ya vi mi rol':'I have seen my role',
  'Fuiste eliminado':'You were eliminated','Elegí a quién llevarte con vos.':'Choose who to take with you.',
  'Estás eliminado':'You are eliminated','Seguí la partida en silencio, sin dar pistas.':'Keep following the game in silence, without giving any clues.',
  'Es de noche':'It is night','Esta noche los lobos atacaron a <b>{n}</b>.':'Tonight the werewolves attacked <b>{n}</b>.',
  'Esta noche los lobos no atacaron a nadie.':'Tonight the werewolves did not attack anyone.',
  ' Tocá un nombre para usar la poción de muerte.':' Tap a name to use the poison potion.',
  'Usar la poción de vida en {n}':'Use the healing potion on {n}','No usar pociones':'Do not use any potion',
  ' Esta noche no podés repetir a {n}.':' Tonight you cannot choose {n} again.',' Primero: <b>{n}</b>.':' First: <b>{n}</b>.',
  'Votos de la manada':'Pack votes','Todavía nadie eligió.':'Nobody has chosen yet.',
  'Podés cambiar tu voto. Si a los 25 segundos de votar todos no coinciden, decide la mayoría.':'You can change your vote. If you do not all agree 25 seconds after everyone votes, the majority decides.',
  'No hacer nada':'Do nothing',' No hay a quién elegir esta noche.':' There is nobody to choose tonight.',
  'Tocá a quien sospechás. Nadie más lo ve.':'Tap the person you suspect. Nobody else can see it.',
  'Listo. Esperá a que el narrador indique cerrar los ojos.':'Done. Wait for the narrator to tell you to close your eyes.',
  'Mantené los ojos cerrados.':'Keep your eyes closed.','Resultado':'Result',
  'Abrir votación':'Call a vote','¿Contra quién abrís la votación?':'Who do you want to call a vote against?',
  'Esperando que alguien la secunde.':'Waiting for someone to second it.','Secundar votación':'Second the vote',
  'Están pidiendo votar contra vos.':'Someone wants to vote against you.','No podés votar: perdiste tu voto.':'You cannot vote: you lost your vote.',
  '¿Eliminar a esta persona?':'Eliminate this person?','Voto registrado. Esperando a los demás.':'Vote saved. Waiting for the others.',
  'Listo. Esperá el resultado.':'Done. Wait for the result.',
  /* Indicador de equilibrio */
  'Equilibrio':'Balance','Bastante parejo':'Fairly even',
  'Mucha ventaja para los lobos':'Strongly favors the werewolves','Leve ventaja para los lobos':'Slightly favors the werewolves',
  'Leve ventaja para la aldea':'Slightly favors the village','Mucha ventaja para la aldea':'Strongly favors the village',
  'Para emparejar: sumá roles de la aldea o quitá un lobo.':'To even it out: add village roles or remove a werewolf.',
  'Para emparejar: sumá un lobo o un rol del bando de los lobos, o quitá roles de la aldea.':"To even it out: add a werewolf or a werewolves' team role, or remove village roles.",
  'Calculado para {n} jugadores, el mínimo para este mazo.':'Calculated for {n} players, the minimum for this deck.',
  'Calculado para los {n} jugadores de la sala.':'Calculated for the {n} players in the room.',
  'Es una estimación: sirve de guía, no es exacta.':'It is an estimate: use it as a guide, not as an exact measure.',
  /* Mazos guardados */
  'Mazos guardados':'Saved decks','1 mazo':'1 deck','{n} mazos':'{n} decks','Clásico':'Classic','Intermedio':'Intermediate','Avanzado':'Advanced','Caos':'Chaos',
  'Exportar mazos':'Export decks','Importar mazos':'Import decks','Se importaron {n} mazos.':'Imported {n} decks.','Se importó 1 mazo.':'Imported 1 deck.','No se encontraron mazos nuevos en el archivo.':'No new decks found in the file.','El archivo no contiene una lista de mazos válida.':'The file does not contain a valid deck list.',
  '1 lobo':'1 werewolf','{n} lobos':'{n} werewolves','desde {n} jugadores':'{n}+ players',
  'Usar':'Use','En uso':'In use','Editar':'Edit','Editar {n}':'Edit {n}','Compartir':'Share','Compartir {n}':'Share {n}','¡Enlace copiado!':'Link copied!','Copiar enlace del mazo actual':'Copy link for current deck','Copiá este enlace para compartir el mazo:':'Copy this link to share the deck:','Mazo cargado desde el enlace':'Deck loaded from link','Mazo cargado desde el enlace: «{n}»':'Deck loaded from link: “{n}”','Todavía no hay mazos guardados.':'There are no saved decks yet.',
  'Cargá un mazo con un toque: cambia los lobos y los roles, no las reglas. Se guardan en este dispositivo.':'Load a deck with one tap: it changes the werewolves and the roles, not the rules. Decks are saved on this device.',
  'Cambiaste los roles de «{n}».':'You changed the roles of “{n}”.','Guardar los cambios':'Save changes','Guardar como mazo nuevo':'Save as a new deck',
  'Guardar los roles elegidos como mazo':'Save the chosen roles as a deck','Editar mazo':'Edit deck','Guardar mazo':'Save deck',
  'Nombre del mazo':'Deck name','Por ejemplo: Clase de 3.º':'For example: Year 9 class',
  'Roles de este mazo:':'Roles in this deck:','Se guarda con los roles elegidos ahora:':'It will be saved with the roles chosen now:',
  'Reemplazar sus roles por los elegidos ahora':'Replace its roles with the ones chosen now','Elegidos ahora:':'Chosen now:',
  'Eliminar mazo':'Delete deck','Ya hay un mazo con ese nombre.':'There is already a deck with that name.',
  '¿Eliminar el mazo «{n}»? No se puede deshacer.':'Delete the deck “{n}”? This cannot be undone.',
  'Pantalla siempre encendida':'Keep screen awake','Pantalla encendida (desactivada)':'Keep screen awake (off)',
  'Cae la noche':'Night falls','Amanece':'Dawn breaks',
  'Copiar enlace de invitación':'Copy invite link','Copiá este enlace para invitar a la sala:':'Copy this link to invite players:',
  'Primera noche sin ataques':'No attacks on Night 1','En la noche 1 nadie muere: lobos y asesinos recién atacan desde la noche 2.':'Nobody dies on Night 1: werewolves and killers only attack from Night 2.',
  'Votaciones máximas por día':'Max votes per day','Al alcanzar el límite, hay que pasar a la noche.':'Once reached, the village must go to sleep.',
  'Se alcanzó el límite de votaciones por hoy.':'Today’s vote limit has been reached.',
  'Rociados con gasolina: <b>{n}</b>':'Doused in gasoline: <b>{n}</b>',
  'Esta noche la manada eligió a <b>{n}</b>. Podés infectarlo para convertirlo en lobo.':'Tonight the pack chose <b>{n}</b>. You can infect them to turn them into a werewolf.',
  'Infectar a {n} (se convierte en lobo)':'Infect {n} (turns into a werewolf)',
  'Prender fuego (1 rociado)':'Ignite (1 doused)','Prender fuego ({n} rociados)':'Ignite ({n} doused)',
  'Hay una nueva versión disponible.':'A new version is available.','Actualizar':'Update','Cerrar aviso':'Dismiss',
  'Guía y catálogo de roles':'Guide & role glossary',
  'Tu manada':'Your pack','(vos)':'(you)','Nuevo':'New','eligiendo…':'choosing…',
  '¡Se sumó un nuevo lobo a la manada: {n}!':'A new werewolf joined the pack: {n}!',
  '¡Se sumaron nuevos lobos a la manada: {n}!':'New werewolves joined the pack: {n}!'
};

/* Para las pruebas (tests/i18n.test.mjs). */
export const _test={MSG,LINES,ROLES_EN,EN};
