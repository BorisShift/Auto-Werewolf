/* ============================================================
   Motor del juego: reglas puras, sin Firebase ni pantalla.
   Todo lo que depende de un rol vive en su ficha. Para sumar un rol nuevo:
   1) escribir su ficha en R (ver la guía de campos más abajo);
   2) si usa un efecto nocturno nuevo, agregar su manejador en H;
   3) si actúa de día con un efecto nuevo, agregarlo en DAYFX;
   4) si crea un vínculo nuevo entre jugadores, describirlo en LINKS;
   5) agregar una prueba en tests/engine.test.mjs.
   ============================================================ */

/* ---------- Guía de campos de una ficha ----------
   n, ic, desc          nombre, ícono y descripción que ve el jugador.
   w                    peso de balance: positivo ayuda a la aldea, negativo a los lobos (aldeano +1, lobo -6).
                        Es una estimación inicial: se ajusta con partidas reales y simulaciones.
   team                 'aldea' | 'lobos' | 'solo' | 'neutral'. Decide quién gana (ver WINS).
                        'solo' impide que gane cualquier otro bando mientras viva; 'neutral' no impide nada (juega su propia partida).
   base                 true para lobo y aldeano: no se activan en el lobby, se reparten por cantidad.
   max                  cuántas copias se pueden poner en el lobby (por defecto 1).
   pack                 integra la manada: ve a sus compañeros, comparte el canal de votos y cuenta como lobo para el agua bendita.
   joins                ['turno',...]: además de su turno propio, actúa en el turno de otro rol (un lobo vidente se suma al de la manada).
   seesPack             ve quiénes son los de la manada sin ser parte (el Esbirro).
   immuneTo             ['turno',...]: los ataques de esos turnos no le hacen nada.
   know                 ve quiénes más tienen su mismo rol (por ejemplo, unas hermanas).
   appears              {role, team}: cómo lo ven las investigaciones (un lobo disfrazado de aldeano, por ejemplo).
   lives                cuántos ataques nocturnos hacen falta para matarlo (por defecto 1).
   onAttacked           {convert:'rol', by:['turno',...]}: si lo atacan esos turnos, cambia de rol en vez de morir.
   onDeath              {action:'shoot', causes:[...]}: al morir hace algo. causes filtra por causa de muerte
                        ('night', 'lynch', 'dayfx', 'link', 'shot'); sin causes, por cualquier causa.
   onLynch              {survive:true, reveal:true, noVote:true, text}: la primera vez que lo eliminan por votación sobrevive,
                        puede quedar revelado y perder el voto.
   vote                 {weight:2}: cuánto vale su voto de día (por defecto 1).
   win                  {prio, text, check(A, todos, yo)}: condición de victoria propia (A = vivos).
   night                acción nocturna:
     order               orden de llamada.  step: turno de otro rol al que se suma (por defecto, el suyo).
     prio                orden de resolución al amanecer (menor primero).
     effect              al amanecer: 'kill' | 'protect' | 'guard' | 'block' | 'swap'.
                         en el momento: 'inspect' (investigar) | 'compare' (¿mismo bando?) | 'link' (vínculo) |
                         'choose' (elegir entre options) | 'copy' (copiar el rol de alguien) | 'witch' (pociones de la Bruja).
     options             para 'choose': [{id, label, role}]; elegir la opción convierte al jugador en ese rol.
     charges             acciones de un solo uso por separado (las pociones de la Bruja): ['heal','kill'].
     call, plural        cómo lo llama el narrador ("Lobos, abran los ojos").
     lines               frases de ambientación que el narrador dice antes de llamarlo.
     group               varios jugadores votan juntos y deben coincidir. Si no, cada copia del rol actúa por separado.
     pick                1 o 2 objetivos.
     first               solo la primera noche.  once: una sola vez en la partida.  optional: puede no hacer nada.
     reveal              para 'inspect': 'role' (rol exacto) o 'team' (solo el bando).
     link                para 'link': tipo de vínculo (ver LINKS).
     killText(n)         para 'kill': cómo se anuncia la muerte.
     ask                 instrucción en pantalla.
     targets(me,A,ctx)   a quiénes puede elegir. me = id propio, A = vivos, ctx = {mates,kin,last,noRepeat,dead}.
     chron(t)            línea de la crónica final (t = nombre o "A y B").
   day                  acción de día: {once, effect, label, ask, targets, chron}. */
export const R={
  cupido:{n:'Cupido',ic:'💘',team:'aldea',w:-3,
    desc:'La primera noche unís a dos jugadores como amantes. Si uno muere, el otro también.',
    night:{order:1,first:true,pick:2,effect:'link',link:'love',call:'Cupido',ask:'Elegí a los dos enamorados.',
      lines:['Una flecha corta el aire de la noche.','El amor también despierta de noche.'],
      targets:(me,A)=>A,chron:t=>`💘 Cupido unió a ${t} como amantes.`}},
  nino:{n:'Niño travieso',ic:'🎭',team:'aldea',w:-1,
    desc:'Una sola vez en la partida, de noche, podés intercambiar el rol de dos jugadores. Ellos reciben un aviso privado al amanecer.',
    night:{order:2,prio:5,pick:2,once:true,optional:true,effect:'swap',call:'Niño travieso',ask:'Elegí a dos jugadores para intercambiar sus roles.',
      lines:['Unos pasitos traviesos recorren el pueblo.','Alguien tiene ganas de hacer una travesura.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🎭 El Niño travieso eligió intercambiar a ${t}.`}},
  lobo:{n:'Lobo',ic:'🐺',team:'lobos',w:-6,base:true,pack:true,
    desc:'Cada noche, junto a los demás lobos, elegís a quién devorar.',
    night:{order:3,prio:30,effect:'kill',call:'Lobos',plural:true,group:true,ask:'Pónganse de acuerdo y voten a quién devorar.',
      lines:['Los lobos huelen sangre esta noche.','Se escuchan aullidos a lo lejos.','Unos ojos amarillos brillan en la oscuridad.','Algo se mueve entre los árboles.'],
      killText:n=>`${n} fue devorado por los lobos.`,
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.mates||[]).includes(x.id)),chron:t=>`🐺 Los lobos eligieron atacar a ${t}.`}},
  doctor:{n:'Doctor',ic:'🩺',team:'aldea',w:4,
    desc:'Cada noche protegés a un jugador del ataque de los lobos.',
    night:{order:4,prio:10,effect:'protect',call:'Doctor',ask:'Elegí a quién proteger.',
      lines:['El maletín se abre en silencio.','Alguien prepara vendas en la oscuridad.','Hay una vida que se puede salvar esta noche.'],
      targets:(me,A,c={})=>A.filter(x=>!(c.noRepeat&&c.last&&x.id===c.last)),chron:t=>`🩺 El Doctor protegió a ${t}.`}},
  vidente:{n:'Vidente',ic:'🔮',team:'aldea',w:7,
    desc:'Cada noche descubrís el rol exacto de un jugador.',
    night:{order:5,prio:40,effect:'inspect',reveal:'role',call:'Vidente',ask:'Elegí a quién investigar.',
      lines:['La bola de cristal empieza a brillar.','Las cartas del destino esperan.','Una luz tenue se enciende en la ventana de la vidente.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🔮 La Vidente investigó a ${t}.`}},
  cazador:{n:'Cazador',ic:'🏹',team:'aldea',w:3,onDeath:{action:'shoot'},
    desc:'Si morís, por la causa que sea, elegís a quién llevarte con vos.'},
  cura:{n:'Cura',ic:'✝️',team:'aldea',w:3,
    desc:'Una sola vez, de día, podés arrojar agua bendita sobre alguien: si es lobo muere; si no, morís vos.',
    day:{once:true,effect:'holy',label:'✝️ Arrojar agua bendita (una sola vez)',ask:'¿Sobre quién? Si no es lobo, morirás vos.',
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`✝️ El Cura arrojó agua bendita sobre ${t}.`}},
  humano:{n:'Humano maldito',ic:'🩸',team:'aldea',w:-3,onAttacked:{convert:'lobo',by:['lobo']},
    desc:'Sos de la aldea. Si los lobos te atacan no morís: te convertís en lobo en secreto y actuás con ellos desde la noche siguiente.'},
  /* ----- Aldea ----- */
  alcalde:{n:'Alcalde',ic:'🎖️',team:'aldea',w:2,vote:{weight:2},
    desc:'Tu voto de día vale doble.'},
  tonto:{n:'Tonto del pueblo',ic:'🤪',team:'aldea',w:2,
    onLynch:{survive:true,reveal:true,noVote:true,text:n=>`En el último momento el pueblo se apiada de ${n}: sobrevive, pero ya no puede votar.`},
    desc:'La primera vez que te eliminen por votación sobrevivís: quedás revelado y perdés el voto.'},
  anciano:{n:'Anciano',ic:'👴',team:'aldea',w:3,lives:2,
    desc:'Resistís el primer ataque de los lobos. El segundo te mata.'},
  guardaespaldas:{n:'Guardaespaldas',ic:'🛡️',team:'aldea',w:3,
    desc:'Cada noche elegís a alguien para cuidar. Si los lobos lo atacan, morís vos en su lugar.',
    night:{order:4.2,prio:10,effect:'guard',call:'Guardaespaldas',ask:'Elegí a quién cuidar esta noche.',
      lines:['Alguien monta guardia en la oscuridad.','Unos pasos firmes recorren el pueblo.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🛡️ El Guardaespaldas cuidó a ${t}.`}},
  aprendiz:{n:'Vidente aprendiz',ic:'🔭',team:'aldea',w:4,
    desc:'Cada noche descubrís el bando de un jugador, pero no su rol exacto.',
    night:{order:5.2,prio:40,effect:'inspect',reveal:'team',call:'Vidente aprendiz',ask:'Elegí a quién investigar.',
      lines:['Una aprendiz hojea su libro de presagios.','Una vela tiembla en la ventana de la aprendiz.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🔭 La Vidente aprendiz investigó a ${t}.`}},
  bruja:{n:'Bruja',ic:'🧪',team:'aldea',w:4,
    desc:'Tenés dos pociones de un solo uso: la de vida salva a la víctima de los lobos (que ves esa noche) y la de muerte mata a quien elijas. Una poción por noche.',
    night:{order:3.6,prio:35,effect:'witch',charges:['heal','kill'],call:'Bruja',ask:'Elegí una poción o no uses ninguna.',
      lines:['Un caldero burbujea en la casa del bosque.','Huele a hierbas y a secretos.'],
      killText:n=>`${n} murió envenenado.`,
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🧪 La Bruja actuó sobre ${t}.`}},
  medium:{n:'Médium',ic:'🕯️',team:'aldea',w:2,
    desc:'Cada noche hablás con un muerto y descubrís qué rol tenía.',
    night:{order:5.6,prio:40,effect:'inspect',reveal:'role',call:'Médium',ask:'Elegí a qué muerto consultar.',
      lines:['Las velas parpadean: los muertos quieren hablar.','Un susurro llega desde el cementerio.'],
      targets:(me,A,c={})=>c.dead||[],chron:t=>`🕯️ El Médium consultó a ${t}.`}},
  detective:{n:'Detective',ic:'🕵️',team:'aldea',w:4,
    desc:'Cada noche elegís a dos jugadores y descubrís si son del mismo bando.',
    night:{order:5.4,prio:40,pick:2,effect:'compare',call:'Detective',ask:'Elegí a dos jugadores para comparar.',
      lines:['Alguien repasa sus notas a la luz de un farol.','Una lupa brilla en la oscuridad.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🕵️ El Detective comparó a ${t}.`}},
  /* ----- Lobos ----- */
  esbirro:{n:'Esbirro',ic:'🦹',team:'lobos',w:-6,seesPack:true,appears:{role:'aldeano',team:'aldea'},
    desc:'Sabés quiénes son los lobos y ganás con ellos, pero no sos lobo: no atacás de noche y las investigaciones te ven como aldeano.'},
  lobo_vidente:{n:'Lobo vidente',ic:'👁️',team:'lobos',w:-9,pack:true,joins:['lobo'],
    desc:'Atacás con la manada y, además, cada noche descubrís el rol de un jugador.',
    night:{order:3.3,prio:40,effect:'inspect',reveal:'role',call:'Lobo vidente',ask:'Elegí a quién investigar.',
      lines:['Unos ojos de lobo ven más allá de la oscuridad.'],
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.mates||[]).includes(x.id)),chron:t=>`👁️ El Lobo vidente investigó a ${t}.`}},
  /* ----- Solitarios y bandos propios ----- */
  asesino:{n:'Asesino en serie',ic:'🔪',team:'solo',w:-8,immuneTo:['lobo'],
    desc:'Jugás solo. Cada noche matás a alguien y ganás si quedás último (o con un solo rival). Los lobos no pueden matarte.',
    win:{prio:20,text:'El asesino en serie ha ganado.',check:(A,all,me)=>me.alive&&A.length<=2},
    night:{order:6,prio:32,effect:'kill',call:'Asesino en serie',ask:'Elegí a tu víctima.',
      lines:['Un cuchillo brilla bajo la luna.','Alguien camina solo por el pueblo, y no está de paseo.'],
      killText:n=>`${n} fue asesinado.`,
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🔪 El Asesino en serie eligió a ${t}.`}},
  curtidor:{n:'Curtidor',ic:'🪓',team:'neutral',w:-2,
    desc:'Estás harto de la vida en el pueblo: ganás solo si te eliminan por votación. Si pasa, la partida termina y pierden todos los demás.',
    win:{prio:5,text:'El curtidor ha ganado: consiguió que lo eliminaran.',check:(A,all,me)=>!!me.lynched}},
  perro:{n:'Perro lobo',ic:'🐕',team:'aldea',w:-2,
    desc:'La primera noche elegís de qué lado jugar: seguís siendo un aldeano o te unís a los lobos como un Lobo más.',
    night:{order:0.5,first:true,effect:'choose',call:'Perro lobo',ask:'Elegí de qué lado vas a jugar.',
      options:[{id:'aldea',label:'🐕 Quedarme con la aldea',role:'aldeano'},{id:'lobos',label:'🐺 Unirme a los lobos',role:'lobo'}],
      lines:['Un perro aúlla, sin saber si es perro o lobo.'],
      targets:()=>[],chron:t=>`🐕 El Perro lobo eligió: ${t}.`}},
  doble:{n:'Doble',ic:'🪞',team:'aldea',w:0,
    desc:'La primera noche elegís a alguien y copiás su rol: desde ese momento sos eso, con su bando y sus poderes.',
    night:{order:0.4,first:true,effect:'copy',call:'Doble',ask:'Elegí a quién copiar.',
      lines:['Un espejo refleja una cara que no es la suya.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🪞 El Doble copió a ${t}.`}},
  /* ----- Base ----- */
  aldeano:{n:'Aldeano',ic:'🧑‍🌾',team:'aldea',w:1,base:true,
    desc:'No tenés poderes. Tu arma es tu voto.'}
};

/* ---------- Vínculos entre jugadores ----------
   Se guardan en secret/{id}/links/{tipo} = id del otro.
   mutual            los dos quedan vinculados entre sí (si no, solo quien eligió conoce al otro).
   showRole          cada uno ve el rol del otro.
   onPartnerDeath    'die' (muere con él) | {convert:'rol'} (cambia de rol cuando el otro muere).
   wake              {call, plural, secs}: después de crear el vínculo, el narrador despierta a los vinculados para que se reconozcan.
   deathText(n)      anuncio cuando muere por el vínculo.
   convertText       aviso privado cuando cambia de rol por el vínculo. */
export const LINKS={
  love:{n:'amante',ic:'💘',mutual:true,showRole:true,onPartnerDeath:'die',
    wake:{call:'Amantes',plural:true,secs:9},
    deathText:n=>`${n} murió de amor.`}
};
export const linkOf=(p,type)=>p&&p.links?p.links[type]:undefined;

/* ---------- Bandos y condiciones de victoria ----------
   Se revisan de menor a mayor prio; gana la primera que se cumple.
   Las condiciones propias de cada rol (campo win de la ficha) entran con su prio (por defecto 20). */
export const teamOf=p=>p.team||R[p.role]?.team;
export const WINS={
  amantes:{prio:10,n:'Los amantes',text:'Los amantes han ganado.',
    check:A=>A.length===2&&linkOf(A[0],'love')===A[1].id&&linkOf(A[1],'love')===A[0].id},
  /* Los lobos ganan si queda alguien de la manada y su bando (incluido el Esbirro) es al menos la mitad de los vivos. */
  lobos:{prio:50,n:'Los lobos',text:'Los lobos han ganado.',
    check:A=>{const w=A.filter(p=>teamOf(p)==='lobos').length;return A.some(p=>R[p.role]?.pack)&&w*2>=A.length&&!A.some(p=>teamOf(p)==='solo')}},
  /* La aldea gana cuando no queda nadie de la manada ni ningún solitario (los neutrales y el Esbirro no lo impiden). */
  aldea:{prio:60,n:'La aldea',text:'La aldea ha ganado.',
    check:A=>!A.some(p=>R[p.role]?.pack||teamOf(p)==='solo')}
};
/* ps: [{id,alive,role,links,...}]. Devuelve el id de la victoria (clave de WINS o del rol) o null si la partida sigue. */
export function winner(ps){
  const A=ps.filter(p=>p.alive),c=[];
  Object.entries(WINS).forEach(([id,w])=>c.push({id,prio:w.prio,ok:()=>w.check(A,ps)}));
  ps.forEach(p=>{const w=R[p.role]?.win;if(w)c.push({id:p.role,prio:w.prio??20,ok:()=>w.check(A,ps,p)})});
  c.sort((a,b)=>a.prio-b.prio);
  for(const x of c)if(x.ok())return x.id;
  return null;
}
export const winInfo=id=>WINS[id]||R[id]?.win||{text:'Terminó la partida.'};

/* Roles que se activan en el lobby (todos menos los de base) y cuántas copias admite cada uno. */
export const specials=()=>Object.keys(R).filter(k=>!R[k].base);
export const maxCopies=k=>R[k]?.max||1;

/* Configuración con la que un rol actúa en un turno (la suya propia, o la del turno al que se suma con joins). null si no actúa. */
export function stepCfg(role,step){
  const r=R[role];if(!r)return null;
  if(r.night&&(r.night.step||role)===step)return r.night;
  if(r.joins&&r.joins.includes(step))return R[step]?.night||null;
  return null;
}
/* ¿Este rol actúa en este turno de la noche? */
export const actsIn=(role,step)=>!!stepCfg(role,step);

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

/* Bloqueos: una acción se anula si TODOS los que la hicieron fueron bloqueados antes en la noche.
   (El rol que bloquea tiene que ser llamado antes, con un order menor.) */
export function isBlocked(q,ids){
  const b=new Set(q.filter(e=>e.type==='block').map(e=>e.t));
  return ids.length>0&&ids.every(i=>b.has(i));
}

/* Lo que ve una investigación: respeta el disfraz (appears) de cada ficha. */
export function seen(p){const a=R[p.role]?.appears||{};return {role:a.role||p.role,team:a.team||teamOf(p)}}
const TEAMTXT={aldea:'es de la aldea',lobos:'es de los lobos',solo:'juega por su cuenta',neutral:'juega por su cuenta'};
export function inspectText(name,p,mode='role'){
  const s=seen(p);
  return mode==='team'?`${name} ${TEAMTXT[s.team]||'es un misterio'}.`:`${name} es ${R[s.role]?.n||'un misterio'}.`;
}

/* Detective: ¿son del mismo bando? (respeta disfraces) */
export function compareText(na,a,nb,b){
  return seen(a).team===seen(b).team?`${na} y ${nb} son del mismo bando.`:`${na} y ${nb} son de bandos distintos.`;
}

/* ---------- Efectos nocturnos ----------
   Se aplican por prioridad sobre un mapa de roles de los vivos, así un intercambio (prio 5) ya cuenta cuando los lobos atacan (prio 30).
   Cada entrada de la cola: {type, t, prio, by (turno), who (ids de quienes actuaron)}. */
export const H={
  swap:(e,s)=>{const [a,b]=e.t;if(!(a in s.roles)||!(b in s.roles)||a===b)return;[s.roles[a],s.roles[b]]=[s.roles[b],s.roles[a]];s.swaps.push([a,b])},
  protect:(e,s)=>{s.shield.add(e.t)},
  /* El guardián recibe el ataque en lugar de su protegido. */
  guard:(e,s)=>{const g=(e.who||[])[0];if(g&&g!==e.t)s.guard[e.t]=g},
  kill:(e,s)=>{
    let t=e.t;if(!(t in s.roles)||s.deadSet.has(t))return;
    if(R[s.roles[t]]?.immuneTo?.includes(e.by)){s.immune.push(t);return}
    if(s.shield.has(t)){s.saved.add(t);return}
    const g=s.guard[t];
    if(g&&(g in s.roles)&&!s.deadSet.has(g)){s.saved.add(t);s.guarded.push([t,g]);t=g;if(s.shield.has(t))return}
    const r=R[s.roles[t]],c=r?.onAttacked;
    if(c&&(!c.by||c.by.includes(e.by))){s.converted.push(t);s.roles[t]=c.convert;return}
    if((r?.lives||1)>1){const h=(s.hits[t]||0)+1;s.hits[t]=h;if(h<r.lives){s.resisted.push(t);return}}
    s.deadSet.add(t);s.dead.push({id:t,by:e.by});
  },
  inspect:()=>{},
  block:()=>{}
};
/* q: cola de la noche.  roles: {id: rol} de los vivos.  hits: ataques recibidos en noches anteriores (para lives).
   Devuelve roles finales, muertos [{id,by}], salvados, guardias que se sacrificaron, convertidos, intercambios, golpes resistidos y el nuevo mapa de golpes. */
export function resolveNight(q,roles,hits={}){
  const s={roles:{...roles},shield:new Set(),guard:{},guarded:[],deadSet:new Set(),dead:[],saved:new Set(),converted:[],swaps:[],hits:{...hits},resisted:[],immune:[]};
  [...q].sort((a,b)=>(a.prio||0)-(b.prio||0)).forEach(e=>{if(H[e.type])H[e.type](e,s)});
  return {roles:s.roles,dead:s.dead,saved:[...s.saved],guarded:s.guarded,converted:s.converted,swaps:s.swaps,resisted:s.resisted,immune:s.immune,hits:s.hits};
}

/* ---------- Muertes ---------- */
/* ¿Qué hace este jugador al morir por esta causa? (null si nada) */
export function deathAction(p,cause){
  const d=R[p.role]?.onDeath;if(!d)return null;
  if(d.causes&&!d.causes.includes(cause))return null;
  return d.action;
}
/* Al morir deadId, ¿qué les pasa a sus vinculados? Devuelve [{id, type, action}] con action 'die' o {convert}. */
export function partnerEffects(ps,deadId){
  const out=[];
  ps.filter(p=>p.alive&&p.id!==deadId&&p.links).forEach(p=>Object.entries(p.links).forEach(([type,o])=>{
    if(o===deadId&&LINKS[type]?.onPartnerDeath)out.push({id:p.id,type,action:LINKS[type].onPartnerDeath});
  }));
  return out;
}
/* Quiénes más tienen su mismo rol (solo si la ficha tiene know). */
export const kinOf=(ps,p)=>R[p.role]?.know?ps.filter(x=>x.id!==p.id&&x.role===p.role).map(x=>x.id):[];

/* ---------- Efectos de día ---------- */
export const DAYFX={
  holy:(actor,target)=>target&&target.alive&&R[target.role]?.pack
    ?{dies:target.id,text:n=>`${n} murió por el agua bendita.`}
    :{dies:actor.id,text:n=>`${n} murió: el agua bendita cayó sobre un inocente.`}
};

/* ---------- Votación de día ---------- */
/* Peso del voto: 0 si perdió el voto (por ejemplo, tras sobrevivir a una votación). */
export const voteWeight=p=>p.novote?0:(R[p.role]?.vote?.weight??1);
/* votes: {id: 1|0}.  alive: jugadores vivos.  Hace falta mayoría absoluta del peso total; quien no votó no suma a favor. */
export function voteResult(votes,alive){
  let yes=0,no=0,total=0;
  alive.forEach(p=>{const w=voteWeight(p);total+=w;const v=(votes||{})[p.id];if(v===1)yes+=w;else if(v===0)no+=w});
  return {yes,no,miss:Math.max(0,total-yes-no),out:yes*2>total};
}
/* Qué pasa con quien pierde la votación. survive solo vale la primera vez (spared marca que ya la usó). */
export function lynchOutcome(p){
  const L=R[p.role]?.onLynch;
  if(L&&L.survive&&!p.spared)return {dies:false,reveal:!!L.reveal,noVote:!!L.noVote,text:L.text||(n=>`${n} sobrevive a la votación.`)};
  return {dies:true};
}

/* ---------- Lobby ---------- */
/* sp: lista de roles especiales elegidos (puede repetir roles con max > 1). Devuelve el error o null. */
export function checkSetup(n,wolves,sp){
  if(n<5)return 'Hacen falta al menos 5 jugadores.';
  if(wolves<1)return 'Tiene que haber al menos un lobo.';
  const c=deckCount(sp),over=Object.keys(c).find(k=>c[k]>maxCopies(k));
  if(over)return `${R[over]?.n||over} admite como máximo ${maxCopies(over)}.`;
  if(wolves+sp.length>n)return 'Hay más roles que jugadores.';
  const lw=wolves+sp.filter(k=>R[k]?.team==='lobos').length;
  if(lw*2>=n)return 'El bando de los lobos debe ser menos de la mitad de los jugadores.';
  return null;
}
export function buildDeck(n,wolves,sp,rnd=Math.random){
  const d=[...Array(wolves).fill('lobo'),...sp,...Array(Math.max(0,n-wolves-sp.length)).fill('aldeano')];
  for(let i=d.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[d[i],d[j]]=[d[j],d[i]]}
  return d;
}
/* Balance de un mazo: suma de pesos. Cerca de 0 es parejo; positivo favorece a la aldea, negativo a los lobos. */
export const weight=k=>R[k]?.w??0;
export const balance=deck=>deck.reduce((s,k)=>s+weight(k),0);
/* Conteo de roles en juego, para mostrarlo a todos sin decir quién tiene cada uno. */
export const deckCount=deck=>deck.reduce((c,r)=>(c[r]=(c[r]||0)+1,c),{});
