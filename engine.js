/* ============================================================
   Motor del juego: reglas puras, sin Firebase ni pantalla.
   Todo lo que depende de un rol vive en su ficha. Para sumar un rol nuevo:
   1) escribir su ficha en R;
   2) si usa un efecto nocturno nuevo, agregar su manejador en H;
   3) si actúa de día con un efecto nuevo, agregarlo en DAYFX;
   4) agregar una prueba en tests/engine.test.mjs.
   ============================================================ */

/* Campos de una ficha:
   n, ic, desc          nombre, ícono y descripción que ve el jugador.
   team                 'aldea' | 'lobos'. Decide quién gana.
   base                 true para lobo y aldeano (no se activan en el lobby: se reparten por cantidad).
   pack                 true si integra la manada (ve a sus compañeros y su canal de votos).
   night                acción nocturna:
     order               orden de llamada.
     prio                orden de resolución al amanecer (menor primero).
     effect              'kill' | 'protect' | 'inspect' | 'swap' | 'love'.
     call, plural        cómo lo llama el narrador ("Lobos, abran los ojos").
     group               varios jugadores votan juntos y deben coincidir.
     pick                1 o 2 objetivos.
     first               solo la primera noche.  once: una sola vez en la partida.  optional: puede no hacer nada.
     ask                 instrucción en pantalla.
     targets(me,A,ctx)   a quiénes puede elegir. me = id propio, A = vivos, ctx = {mates,last,noRepeat}.
     chron(t)            línea de la crónica final (t = nombre o "A y B").
   day                  acción de día: {once, effect, label, ask, targets, chron}.
   onDeath              'shoot': al morir elige a quién llevarse.
   onAttacked           {convert:'lobo'}: si los lobos lo atacan, cambia de rol en vez de morir. */
export const R={
  cupido:{n:'Cupido',ic:'💘',team:'aldea',
    desc:'La primera noche unís a dos jugadores como amantes. Si uno muere, el otro también.',
    night:{order:1,first:true,pick:2,effect:'love',call:'Cupido',ask:'Elegí a los dos enamorados.',
      targets:(me,A)=>A,chron:t=>`💘 Cupido unió a ${t} como amantes.`}},
  nino:{n:'Niño travieso',ic:'🎭',team:'aldea',
    desc:'Una sola vez en la partida, de noche, podés intercambiar el rol de dos jugadores. Ellos reciben un aviso privado al amanecer.',
    night:{order:2,prio:5,pick:2,once:true,optional:true,effect:'swap',call:'Niño travieso',ask:'Elegí a dos jugadores para intercambiar sus roles.',
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🎭 El Niño travieso eligió intercambiar a ${t}.`}},
  lobo:{n:'Lobo',ic:'🐺',team:'lobos',base:true,pack:true,
    desc:'Cada noche, junto a los demás lobos, elegís a quién devorar.',
    night:{order:3,prio:30,effect:'kill',call:'Lobos',plural:true,group:true,ask:'Pónganse de acuerdo y voten a quién devorar.',
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.mates||[]).includes(x.id)),chron:t=>`🐺 Los lobos eligieron atacar a ${t}.`}},
  doctor:{n:'Doctor',ic:'🩺',team:'aldea',
    desc:'Cada noche protegés a un jugador del ataque de los lobos.',
    night:{order:4,prio:10,effect:'protect',call:'Doctor',ask:'Elegí a quién proteger.',
      targets:(me,A,c={})=>A.filter(x=>!(c.noRepeat&&c.last&&x.id===c.last)),chron:t=>`🩺 El Doctor protegió a ${t}.`}},
  vidente:{n:'Vidente',ic:'🔮',team:'aldea',
    desc:'Cada noche descubrís el rol exacto de un jugador.',
    night:{order:5,prio:40,effect:'inspect',call:'Vidente',ask:'Elegí a quién investigar.',
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🔮 La Vidente investigó a ${t}.`}},
  cazador:{n:'Cazador',ic:'🏹',team:'aldea',onDeath:'shoot',
    desc:'Si morís, por la causa que sea, elegís a quién llevarte con vos.'},
  cura:{n:'Cura',ic:'✝️',team:'aldea',
    desc:'Una sola vez, de día, podés arrojar agua bendita sobre alguien: si es lobo muere; si no, morís vos.',
    day:{once:true,effect:'holy',label:'✝️ Arrojar agua bendita (una sola vez)',ask:'¿Sobre quién? Si no es lobo, morirás vos.',
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`✝️ El Cura arrojó agua bendita sobre ${t}.`}},
  humano:{n:'Humano maldito',ic:'🩸',team:'aldea',onAttacked:{convert:'lobo'},
    desc:'Sos de la aldea. Si los lobos te atacan no morís: te convertís en lobo en secreto y actuás con ellos desde la noche siguiente.'},
  aldeano:{n:'Aldeano',ic:'🧑‍🌾',team:'aldea',base:true,
    desc:'No tenés poderes. Tu arma es tu voto.'}
};

/* Roles que se activan en el lobby (todos menos los de base). */
export const specials=()=>Object.keys(R).filter(k=>!R[k].base);

/* ¿Este rol actúa en este turno de la noche? (un rol puede sumarse al turno de otro con night.step) */
export const actsIn=(role,step)=>!!R[role]?.night&&(R[role].night.step||role)===step;

/* Turnos de la noche N, en orden. Se llama a un rol aunque su dueño esté muerto (para no delatar nada);
   por eso `present` incluye los roles de vivos y muertos. */
export function nightSteps(present,N){
  const seen=new Set(),out=[];
  Object.entries(R)
    .filter(([k,r])=>r.night&&present.has(k)&&(!r.night.first||N===1))
    .sort((a,b)=>a[1].night.order-b[1].night.order)
    .forEach(([k,r])=>{const s=r.night.step||k;if(!seen.has(s)){seen.add(s);out.push(s)}});
  return out;
}

/* Elección por mayoría (sirve para la manada). Empates: al azar. */
export function tally(ts,rnd=Math.random){
  const c={};ts.forEach(t=>{const k=JSON.stringify(t);c[k]=(c[k]||0)+1});
  const mx=Math.max(...Object.values(c)),top=Object.keys(c).filter(k=>c[k]===mx);
  return JSON.parse(top[Math.floor(rnd()*top.length)]);
}
export const unanimous=ts=>ts.length>0&&new Set(ts.map(t=>JSON.stringify(t))).size===1;

/* Efectos nocturnos. Se aplican por prioridad sobre un mapa de roles de los vivos,
   así un intercambio (prio 5) ya cuenta cuando los lobos atacan (prio 30). */
export const H={
  swap:(e,s)=>{const [a,b]=e.t;if(!(a in s.roles)||!(b in s.roles)||a===b)return;[s.roles[a],s.roles[b]]=[s.roles[b],s.roles[a]];s.swaps.push([a,b])},
  protect:(e,s)=>{s.shield.add(e.t)},
  kill:(e,s)=>{
    const t=e.t;if(!(t in s.roles))return;
    if(s.shield.has(t)){s.saved.add(t);return}
    const conv=R[s.roles[t]]?.onAttacked?.convert;
    if(conv){s.converted.push(t);s.roles[t]=conv}else s.dead.add(t);
  },
  inspect:()=>{}
};
/* q: [{type,t,prio}]  roles: {id: rol} de los vivos.
   Devuelve roles finales, muertos, salvados por protección, convertidos e intercambios aplicados. */
export function resolveNight(q,roles){
  const s={roles:{...roles},shield:new Set(),dead:new Set(),saved:new Set(),converted:[],swaps:[]};
  [...q].sort((a,b)=>(a.prio||0)-(b.prio||0)).forEach(e=>{if(H[e.type])H[e.type](e,s)});
  return {roles:s.roles,dead:[...s.dead],saved:[...s.saved],converted:s.converted,swaps:s.swaps};
}

/* Efectos de día: devuelven quién muere y el texto del anuncio. */
export const DAYFX={
  holy:(actor,target)=>target&&target.alive&&R[target.role]?.team==='lobos'
    ?{dies:target.id,text:n=>`${n} murió por el agua bendita.`}
    :{dies:actor.id,text:n=>`${n} murió: el agua bendita cayó sobre un inocente.`}
};

/* ps: [{id,alive,role,lover}] */
export function winner(ps){
  const A=ps.filter(p=>p.alive);
  if(A.length===2&&A[0].lover&&A[0].lover===A[1].id)return 'amantes';
  const w=A.filter(p=>R[p.role]?.team==='lobos').length;
  return w===0?'aldea':w*2>=A.length?'lobos':null;
}

/* Votación de día: hace falta mayoría absoluta de los vivos. Quien no votó no suma a favor. */
export function voteResult(votes,aliveCount){
  const vs=Object.values(votes||{}),yes=vs.filter(x=>x===1).length,no=vs.filter(x=>x===0).length;
  return {yes,no,miss:Math.max(0,aliveCount-yes-no),out:yes*2>aliveCount};
}

/* Validación del lobby. Devuelve el error o null. */
export function checkSetup(n,wolves,sp){
  if(n<5)return 'Hacen falta al menos 5 jugadores.';
  if(wolves<1)return 'Tiene que haber al menos un lobo.';
  if(wolves+sp.length>n)return 'Hay más roles que jugadores.';
  if(wolves*2>=n)return 'Los lobos deben ser menos de la mitad de los jugadores.';
  return null;
}
export function buildDeck(n,wolves,sp,rnd=Math.random){
  const d=[...Array(wolves).fill('lobo'),...sp,...Array(Math.max(0,n-wolves-sp.length)).fill('aldeano')];
  for(let i=d.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[d[i],d[j]]=[d[j],d[i]]}
  return d;
}
/* Conteo de roles en juego, para mostrarlo a todos sin decir quién tiene cada uno. */
export const deckCount=deck=>deck.reduce((c,r)=>(c[r]=(c[r]||0)+1,c),{});
