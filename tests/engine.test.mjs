/* Pruebas del motor. Se corren desde la carpeta del proyecto con:  node --test tests/engine.test.mjs  */
import test from 'node:test';
import assert from 'node:assert/strict';
import {R,LINKS,WINS,specials,maxCopies,actsIn,nightSteps,tally,unanimous,isBlocked,seen,resolveNight,
  deathAction,partnerEffects,deathChain,kinOf,DAYFX,winner,voteWeight,voteResult,lynchOutcome,setupIssue,buildDeck,deckCount,weight,balance,
  stepCfg,validChoice,fullDeck,minPlayers,balanceLevel,encodeDeck,parseDeck} from '../engine.js';

const p=(id,role,alive=true,extra={})=>({id,role,alive,...extra});
const fixed=v=>()=>v;
const love=(a,b)=>[{...a,links:{love:b.id}},{...b,links:{love:a.id}}];
/* Ficha temporal: se agrega a R solo durante la prueba. */
function withRole(key,ficha,fn){R[key]=ficha;try{fn()}finally{delete R[key]}}

/* ---------- Fichas ---------- */

test('todas las fichas tienen monograma único y reglas completas', ()=>{
  const seenAbbr=new Set();
  for(const [k,r] of Object.entries(R)){
    assert.ok(typeof r.abbr==='string'&&r.abbr.length>=1&&r.abbr.length<=2,`${k} sin monograma (abbr) de 1 o 2 letras`);
    assert.ok(!seenAbbr.has(r.abbr),`${k} repite el monograma ${r.abbr}`);seenAbbr.add(r.abbr);
    assert.ok(typeof r.how==='string'&&r.how.length>20,`${k} sin explicación (how)`);
    assert.ok(Array.isArray(r.cases)&&r.cases.length>0,`${k} sin casos especiales (cases)`);
  }
});

test('todas las fichas tienen nombre, ícono, descripción y equipo', ()=>{
  for(const [k,r] of Object.entries(R)){
    assert.ok(r.n&&r.abbr&&r.desc,`${k} incompleta`);
    assert.ok(['aldea','lobos','solo','neutral'].includes(r.team),`${k} sin equipo válido`);
    assert.equal(typeof r.w,'number',`${k} sin peso de balance (w)`);
    if(r.joins)for(const j of r.joins)assert.ok(R[j]?.night,`${k} se suma a un turno inexistente`);
    if(r.night){
      assert.equal(typeof r.night.targets,'function',`${k} sin targets`);
      assert.ok(r.night.call&&r.night.ask,`${k} sin textos`);
      if(r.night.effect==='link')assert.ok(LINKS[r.night.link],`${k} usa un vínculo inexistente`);
      if(r.night.effect==='kill'||r.night.effect==='witch')assert.equal(typeof r.night.killText,'function',`${k} sin killText`);
      if(r.night.effect==='choose')assert.ok(r.night.options.every(o=>R[o.role]),`${k} con una opción a un rol inexistente`);
    }
  }
});

test('specials excluye lobo y aldeano; max por defecto 1', ()=>{
  const s=specials();
  assert.ok(!s.includes('lobo')&&!s.includes('aldeano'));
  assert.ok(s.includes('vidente')&&s.includes('cura'));
  assert.equal(maxCopies('vidente'),1);
});

test('nightSteps: orden de llamada y Cupido solo la primera noche', ()=>{
  const present=new Set(['lobo','vidente','cupido','doctor','aldeano']);
  assert.deepEqual(nightSteps(present,1),['cupido','lobo','doctor','vidente']);
  assert.deepEqual(nightSteps(present,2),['lobo','doctor','vidente']);
  assert.deepEqual(nightSteps(new Set(['lobo','aldeano']),1),['lobo']);
});

test('nightSteps y actsIn: un rol puede sumarse al turno de otro', ()=>{
  withRole('lobo_t',{n:'Lobo de prueba',team:'lobos',desc:'x',pack:true,night:{...R.lobo.night,step:'lobo',order:3}},()=>{
    assert.ok(actsIn('lobo_t','lobo'));
    assert.deepEqual(nightSteps(new Set(['lobo','lobo_t']),2),['lobo']);
  });
  assert.ok(!actsIn('aldeano','lobo'));
});

/* ---------- Objetivos ---------- */

test('targets: los lobos no pueden elegirse entre ellos', ()=>{
  const A=[p('a','lobo'),p('b','lobo'),p('c','aldeano'),p('d','vidente')];
  assert.deepEqual(R.lobo.night.targets('a',A,{mates:['b']}).map(x=>x.id),['c','d']);
});

test('targets: el Doctor no repite si la regla está activa', ()=>{
  const A=[p('a','doctor'),p('b','aldeano'),p('c','aldeano')];
  assert.deepEqual(R.doctor.night.targets('a',A,{noRepeat:true,last:'b'}).map(x=>x.id),['a','c']);
  assert.deepEqual(R.doctor.night.targets('a',A,{noRepeat:false,last:'b'}).map(x=>x.id),['a','b','c']);
});

test('tally y unanimous', ()=>{
  assert.equal(tally(['x','x','y']),'x');
  assert.equal(tally(['x','y'],fixed(0)),'x');
  assert.equal(tally(['x','y'],fixed(.99)),'y');
  assert.deepEqual(tally([['a','b']]),['a','b']);
  assert.ok(unanimous(['x','x']));
  assert.ok(!unanimous(['x','y']));
  assert.ok(!unanimous([]));
});

/* ---------- Resolución de la noche ---------- */

test('resolveNight: el Doctor salva a la víctima de los lobos', ()=>{
  const r=resolveNight([{type:'kill',t:'c',prio:30,by:'lobo'},{type:'protect',t:'c',prio:10}],{a:'lobo',c:'aldeano'});
  assert.deepEqual(r.dead,[]);
  assert.deepEqual(r.saved,['c']);
});

test('resolveNight: sin protección, la víctima muere y se sabe quién la mató', ()=>{
  const r=resolveNight([{type:'kill',t:'c',prio:30,by:'lobo'},{type:'protect',t:'a',prio:10}],{a:'lobo',c:'aldeano'});
  assert.deepEqual(r.dead,[{id:'c',by:'lobo'}]);
});

test('resolveNight: el Humano maldito se convierte si lo atacan los lobos', ()=>{
  const r=resolveNight([{type:'kill',t:'h',prio:30,by:'lobo'}],{a:'lobo',h:'humano'});
  assert.deepEqual(r.dead,[]);
  assert.deepEqual(r.converted,['h']);
  assert.equal(r.roles.h,'lobo');
});

test('resolveNight: onAttacked.by limita la conversión a ciertos atacantes', ()=>{
  const r=resolveNight([{type:'kill',t:'h',prio:35,by:'asesino'}],{a:'lobo',h:'humano'});
  assert.deepEqual(r.converted,[]);
  assert.deepEqual(r.dead,[{id:'h',by:'asesino'}]);
});

test('resolveNight: el intercambio se aplica antes del ataque', ()=>{
  const r=resolveNight([{type:'kill',t:'h',prio:30,by:'lobo'},{type:'swap',t:['h','x'],prio:5}],{a:'lobo',h:'humano',x:'aldeano'});
  assert.deepEqual(r.swaps,[['h','x']]);
  assert.equal(r.roles.x,'humano');
  assert.deepEqual(r.dead,[{id:'h',by:'lobo'}]);
});

test('resolveNight: no se intercambia con un muerto', ()=>{
  const r=resolveNight([{type:'swap',t:['a','zz'],prio:5}],{a:'lobo',b:'aldeano'});
  assert.deepEqual(r.swaps,[]);
});

test('resolveNight: lives — hacen falta varios ataques, y los golpes se acumulan entre noches', ()=>{
  withRole('anciano_t',{n:'Anciano',team:'aldea',desc:'x',lives:2},()=>{
    const q=[{type:'kill',t:'v',prio:30,by:'lobo'}];
    const n1=resolveNight(q,{a:'lobo',v:'anciano_t'});
    assert.deepEqual(n1.dead,[]);
    assert.deepEqual(n1.resisted,['v']);
    assert.equal(n1.hits.v,1);
    const n2=resolveNight(q,{a:'lobo',v:'anciano_t'},n1.hits);
    assert.deepEqual(n2.dead,[{id:'v',by:'lobo'}]);
  });
});

test('resolveNight: el guardián muere en lugar de su protegido', ()=>{
  const q=[{type:'guard',t:'v',prio:10,who:['g']},{type:'kill',t:'v',prio:30,by:'lobo'}];
  const r=resolveNight(q,{a:'lobo',v:'aldeano',g:'aldeano'});
  assert.deepEqual(r.dead,[{id:'g',by:'lobo'}]);
  assert.deepEqual(r.saved,['v']);
  assert.deepEqual(r.guarded,[['v','g']]);
});

test('resolveNight: el guardián protegido por el Doctor sobrevive', ()=>{
  const q=[{type:'guard',t:'v',prio:10,who:['g']},{type:'protect',t:'g',prio:10},{type:'kill',t:'v',prio:30,by:'lobo'}];
  const r=resolveNight(q,{a:'lobo',v:'aldeano',g:'aldeano'});
  assert.deepEqual(r.dead,[]);
});

test('resolveNight: dos ataques al mismo jugador lo matan una sola vez', ()=>{
  const r=resolveNight([{type:'kill',t:'v',prio:30,by:'lobo'},{type:'kill',t:'v',prio:35,by:'asesino'}],{a:'lobo',v:'aldeano'});
  assert.equal(r.dead.length,1);
});

test('isBlocked: se anula solo si todos los que actuaron estaban bloqueados', ()=>{
  const q=[{type:'block',t:'w1'}];
  assert.ok(isBlocked(q,['w1']));
  assert.ok(!isBlocked(q,['w1','w2']));
  assert.ok(!isBlocked(q,[]));
});

/* ---------- Información ---------- */

test('seen: rol exacto o solo el bando, respetando disfraces', ()=>{
  assert.equal(seen(p('a','vidente')).role,'vidente');
  assert.equal(seen(p('l','lobo')).team,'lobos');
  withRole('lobo_disfrazado',{n:'Lobo disfrazado',team:'lobos',desc:'x',appears:{role:'aldeano',team:'aldea'}},()=>{
    const x=p('x','lobo_disfrazado');
    assert.deepEqual(seen(x),{role:'aldeano',team:'aldea'});
    assert.equal(seen(x).role,'aldeano');
    assert.equal(seen(x).team,'aldea');
  });
});

test('kinOf: los roles con know ven a sus pares', ()=>{
  withRole('hermana_t',{n:'Hermana',team:'aldea',desc:'x',know:true,max:2},()=>{
    const ps=[p('a','hermana_t'),p('b','hermana_t'),p('c','aldeano')];
    assert.deepEqual(kinOf(ps,ps[0]),['b']);
    assert.deepEqual(kinOf(ps,ps[2]),[]);
    assert.equal(maxCopies('hermana_t'),2);
  });
});

/* ---------- Muertes y vínculos ---------- */

test('deathAction: el Cazador dispara por cualquier causa; causes filtra', ()=>{
  assert.equal(deathAction(p('c','cazador'),'lynch'),'shoot');
  assert.equal(deathAction(p('c','cazador'),'night'),'shoot');
  assert.equal(deathAction(p('a','aldeano'),'night'),null);
  withRole('vengador_t',{n:'Vengador',team:'aldea',desc:'x',onDeath:{action:'shoot',causes:['lynch']}},()=>{
    assert.equal(deathAction(p('v','vengador_t'),'lynch'),'shoot');
    assert.equal(deathAction(p('v','vengador_t'),'night'),null);
  });
});

test('partnerEffects: el amante muere con su pareja', ()=>{
  const [a,b]=love(p('a','aldeano'),p('b','lobo'));
  assert.deepEqual(partnerEffects([a,b,p('c','aldeano')],'a'),[{id:'b',type:'love',action:'die'}]);
  assert.deepEqual(partnerEffects([a,b],'c'),[]);
});

test('partnerEffects: un vínculo no mutuo puede convertir en vez de matar', ()=>{
  LINKS.modelo_t={n:'modelo',mutual:false,onPartnerDeath:{convert:'lobo'}};
  try{
    const child=p('n','aldeano',true,{links:{modelo_t:'m'}});
    assert.deepEqual(partnerEffects([child,p('m','aldeano')],'m'),[{id:'n',type:'modelo_t',action:{convert:'lobo'}}]);
  }finally{delete LINKS.modelo_t}
});

/* ---------- Muertes en cadena (deathChain: la lógica de kill en la mesa) ---------- */

/* Registra todo lo que la cadena le pide a la mesa. aim: {idDelCazador: idElegido}. */
function spy(aim={}){
  const L={log:[],died:[],asked:[]};
  L.io={
    die:(q,e)=>{L.died.push(q.id);L.log.push(`muere ${q.id} (${e.cause}${e.link?':'+e.link:''}${e.by?':'+e.by:''})`)},
    convert:(id,r,t)=>{L.log.push(`${id} ahora es ${r} (${t})`)},
    shoot:h=>{L.asked.push(h.id);L.log.push(`dispara ${h.id}`);return aim[h.id]??null}
  };
  return L;
}
const vivos=(ps,r)=>ps.map(x=>({...x,alive:x.alive&&!r.dead.includes(x.id)}));

test('deathChain: una muerte sola, sin cadena', async ()=>{
  const L=spy(),ps=[p('a','aldeano'),p('b','lobo'),p('c','vidente')];
  const r=await deathChain(ps,[{id:'a',cause:'night'}],L.io);
  assert.deepEqual(r,{dead:['a'],shots:[],converted:[]});
  assert.deepEqual(L.log,['muere a (night)']);
});

test('deathChain: no modifica la lista de jugadores que recibe', async ()=>{
  const ps=[...love(p('a','aldeano'),p('b','vidente')),p('c','lobo')];
  const copia=JSON.parse(JSON.stringify(ps));
  await deathChain(ps,[{id:'a',cause:'night'}],spy().io);
  assert.deepEqual(ps,copia);
});

test('deathChain: el amante muere de amor después de su pareja', async ()=>{
  const L=spy(),ps=[...love(p('a','aldeano'),p('b','lobo')),p('c','aldeano')];
  const r=await deathChain(ps,[{id:'a',cause:'lynch'}],L.io);
  assert.deepEqual(r.dead,['a','b']);
  assert.deepEqual(L.log,['muere a (lynch)','muere b (link:love)']);
});

test('deathChain: si los dos amantes mueren a la vez, cada uno muere una sola vez', async ()=>{
  const L=spy(),ps=[...love(p('a','aldeano'),p('b','vidente')),p('c','lobo')];
  const r=await deathChain(ps,[{id:'a',cause:'night'},{id:'b',cause:'night'}],L.io);
  assert.deepEqual(r.dead,['a','b']);
  assert.equal(L.died.length,2);
});

test('deathChain: entradas repetidas, muertos o inexistentes se ignoran', async ()=>{
  const ps=[p('a','aldeano'),p('m','aldeano',false),p('w','lobo')];
  const r=await deathChain(ps,[{id:'a',cause:'night'},{id:'a',cause:'night'},{id:'m',cause:'night'},{id:'zz',cause:'night'}],spy().io);
  assert.deepEqual(r.dead,['a']);
});

test('deathChain: el Cazador dispara al morir y su blanco muere por disparo', async ()=>{
  const L=spy({c:'w'}),ps=[p('c','cazador'),p('w','lobo'),p('a','aldeano'),p('b','aldeano')];
  const r=await deathChain(ps,[{id:'c',cause:'night'}],L.io);
  assert.deepEqual(r.dead,['c','w']);
  assert.deepEqual(r.shots,[{by:'c',t:'w'}]);
  assert.deepEqual(L.log,['muere c (night)','dispara c','muere w (shot:c)']);
  /* el disparo deja a la aldea ganando */
  assert.equal(winner(vivos(ps,r)),'aldea');
});

test('deathChain: el Cazador dispara también si lo eligen en la votación', async ()=>{
  const ps=[p('c','cazador'),p('w','lobo'),p('a','aldeano'),p('b','aldeano')];
  const r=await deathChain(ps,[{id:'c',cause:'lynch'}],spy({c:'a'}).io);
  assert.deepEqual(r.dead,['c','a']);
});

test('deathChain: el Cazador puede no disparar', async ()=>{
  const ps=[p('c','cazador'),p('w','lobo'),p('a','aldeano')];
  const r=await deathChain(ps,[{id:'c',cause:'night'}],spy().io);
  assert.deepEqual(r.dead,['c']);
  assert.deepEqual(r.shots,[{by:'c',t:null}]);
});

test('deathChain: un disparo a un muerto, a sí mismo o a nadie no cuenta', async ()=>{
  const ps=[p('c','cazador'),p('w','lobo'),p('m','aldeano',false),p('a','aldeano')];
  for(const t of ['m','c','nadie']){
    const r=await deathChain(ps,[{id:'c',cause:'night'}],spy({c:t}).io);
    assert.deepEqual(r,{dead:['c'],shots:[{by:'c',t:null}],converted:[]},t);
  }
});

test('deathChain: primero mueren todos los de la noche y después dispara el Cazador', async ()=>{
  /* Los lobos mataron al Cazador y la Bruja envenenó a a: el Cazador ya no puede llevarse a a. */
  const L=spy({c:'a'}),ps=[p('c','cazador'),p('a','aldeano'),p('w','lobo'),p('b','aldeano')];
  const r=await deathChain(ps,[{id:'c',cause:'night'},{id:'a',cause:'night'}],L.io);
  assert.deepEqual(L.log,['muere c (night)','muere a (night)','dispara c']);
  assert.deepEqual(r.shots,[{by:'c',t:null}]);
});

test('deathChain: muere la pareja del Cazador; él muere de amor y dispara', async ()=>{
  const L=spy({c:'w'}),ps=[...love(p('a','aldeano'),p('c','cazador')),p('w','lobo'),p('b','aldeano')];
  const r=await deathChain(ps,[{id:'a',cause:'night'}],L.io);
  assert.deepEqual(L.log,['muere a (night)','muere c (link:love)','dispara c','muere w (shot:c)']);
  assert.deepEqual(r.dead,['a','c','w']);
});

test('deathChain: el disparo del Cazador mata a un amante y se lleva a su pareja', async ()=>{
  const L=spy({c:'a'}),ps=[p('c','cazador'),...love(p('a','aldeano'),p('w','lobo')),p('b','aldeano'),p('d','aldeano')];
  const r=await deathChain(ps,[{id:'c',cause:'lynch'}],L.io);
  assert.deepEqual(L.log,['muere c (lynch)','dispara c','muere a (shot:c)','muere w (link:love)']);
  assert.equal(winner(vivos(ps,r)),'aldea');
});

test('deathChain: dos tiradores disparan en orden de muerte y uno puede alcanzar al otro', async ()=>{
  R.tirador_t={n:'Tirador',team:'aldea',desc:'x',onDeath:{action:'shoot'}};
  try{
    /* La noche mata a ambos: dispara primero c y después t. */
    const ps=[p('c','cazador'),p('t','tirador_t'),p('w','lobo'),p('v','lobo'),p('a','aldeano')];
    let L=spy({c:'w',t:'v'});
    let r=await deathChain(ps,[{id:'c',cause:'night'},{id:'t',cause:'night'}],L.io);
    assert.deepEqual(L.asked,['c','t']);
    assert.deepEqual(r.dead,['c','t','w','v']);
    /* Solo muere c, que le dispara a t: t dispara a su vez. */
    L=spy({c:'t',t:'w'});
    r=await deathChain(ps,[{id:'c',cause:'night'}],L.io);
    assert.deepEqual(L.log,['muere c (night)','dispara c','muere t (shot:c)','dispara t','muere w (shot:t)']);
  }finally{delete R.tirador_t}
});

test('deathChain: causes limita cuándo dispara', async ()=>{
  R.vengador_t={n:'Vengador',team:'aldea',desc:'x',onDeath:{action:'shoot',causes:['lynch']}};
  try{
    const ps=[p('v','vengador_t'),p('w','lobo'),p('a','aldeano')];
    let L=spy({v:'w'});
    let r=await deathChain(ps,[{id:'v',cause:'night'}],L.io);
    assert.deepEqual(L.asked,[]);assert.deepEqual(r.dead,['v']);
    r=await deathChain(ps,[{id:'v',cause:'lynch'}],spy({v:'w'}).io);
    assert.deepEqual(r.dead,['v','w']);
  }finally{delete R.vengador_t}
});

test('deathChain: si ya no queda nadie vivo, el Cazador no dispara', async ()=>{
  const L=spy({c:'a'}),ps=love(p('c','cazador'),p('a','aldeano'));
  const r=await deathChain(ps,[{id:'c',cause:'night'}],L.io);
  assert.deepEqual(r.dead,['c','a']);
  assert.deepEqual(L.asked,[]);
});

test('deathChain: un vínculo que convierte cambia el rol, y cuenta si después muere', async ()=>{
  LINKS.modelo_t={n:'modelo',mutual:false,onPartnerDeath:{convert:'cazador'}};
  try{
    /* Al morir m, n se vuelve Cazador; si en la misma cadena muere n, dispara como Cazador. */
    const L=spy({n:'w'}),ps=[p('n','aldeano',true,{links:{modelo_t:'m'}}),p('m','aldeano'),p('w','lobo'),p('a','aldeano')];
    const r=await deathChain(ps,[{id:'m',cause:'night'},{id:'n',cause:'night'}],L.io);
    assert.deepEqual(r.converted,[{id:'n',role:'cazador',type:'modelo_t'}]);
    assert.deepEqual(L.log,['muere m (night)','n ahora es cazador (modelo_t)','muere n (night)','dispara n','muere w (shot:n)']);
    assert.equal(ps[0].role,'aldeano');
  }finally{delete LINKS.modelo_t}
});

test('deathChain: espera a la mesa (io asíncrono) y funciona sin io', async ()=>{
  const ps=[p('c','cazador'),p('w','lobo'),p('a','aldeano')],orden=[];
  const r=await deathChain(ps,[{id:'c',cause:'night'}],{
    die:async q=>{await new Promise(s=>setTimeout(s,5));orden.push(q.id)},
    shoot:async ()=>{await new Promise(s=>setTimeout(s,5));orden.push('tiro');return 'w'}
  });
  assert.deepEqual(orden,['c','tiro','w']);assert.deepEqual(r.dead,['c','w']);
  assert.deepEqual(await deathChain(ps,[{id:'c',cause:'night'}]),{dead:['c'],shots:[{by:'c',t:null}],converted:[]});
});

test('noche completa: el Doctor salva, el Cazador muere, dispara y la aldea gana', async ()=>{
  const ps=[p('c','cazador'),p('w','lobo'),p('d','doctor'),p('a','aldeano'),p('b','aldeano')];
  const roles=Object.fromEntries(ps.map(x=>[x.id,x.role]));
  const n=resolveNight([{type:'kill',t:'a',by:'lobo',prio:30},{type:'protect',t:'a',prio:20},{type:'kill',t:'c',by:'lobo',prio:30}],roles);
  assert.deepEqual(n.saved,['a']);
  const r=await deathChain(ps,n.dead.map(x=>({id:x.id,cause:'night'})),spy({c:'w'}).io);
  assert.deepEqual(r.dead,['c','w']);
  assert.equal(winner(vivos(ps,r)),'aldea');
});

/* ---------- Victoria ---------- */

test('winner: aldea, lobos, amantes y partida en curso', ()=>{
  assert.equal(winner([p('a','aldeano'),p('b','vidente'),p('c','lobo',false)]),'aldea');
  assert.equal(winner([p('a','aldeano'),p('b','lobo')]),'lobos');
  assert.equal(winner([p('a','aldeano'),p('b','vidente'),p('c','lobo')]),null);
  assert.equal(winner(love(p('a','aldeano'),p('b','lobo'))),'amantes');
  /* Amantes del mismo bando: gana su bando, no "los amantes" (así Cupido y los demás de la aldea también ganan). */
  assert.equal(winner([...love(p('a','aldeano'),p('b','vidente')),p('c','cupido',false),p('w','lobo',false)]),'aldea');
  assert.equal(winner([...love(p('x','lobo'),p('y','lobo')),p('v','aldeano',false)]),'lobos');
  assert.equal(WINS.aldea.text,'La aldea ha ganado.');
});

test('winner: un humano convertido cuenta como lobo', ()=>{
  assert.equal(winner([p('a','aldeano'),p('h','lobo')]),'lobos');
});

test('winner: un rol solitario vivo impide que ganen los lobos, y puede tener su propia victoria', ()=>{
  withRole('asesino_t',{n:'Asesino',team:'solo',desc:'x',
    win:{prio:20,text:'El asesino ha ganado.',check:(A,all,me)=>me.alive&&A.length===1}},()=>{
    assert.equal(winner([p('l','lobo'),p('k','asesino_t')]),null);
    assert.equal(winner([p('k','asesino_t'),p('a','aldeano',false)]),'asesino_t');
    assert.equal(R.asesino_t.win.text,'El asesino ha ganado.');
    /* muerto el asesino, gana la aldea */
    assert.equal(winner([p('k','asesino_t',false),p('a','aldeano')]),'aldea');
  });
});

/* ---------- Votación ---------- */

test('voteResult: hace falta mayoría absoluta de los vivos', ()=>{
  const A=['a','b','c','d','e'].map(id=>p(id,'aldeano'));
  assert.deepEqual(voteResult({a:1,b:1,c:0},A),{yes:2,no:1,miss:2,out:false});
  assert.equal(voteResult({a:1,b:1,c:1},A).out,true);
});

test('voteResult: voto doble y jugadores sin voto', ()=>{
  withRole('alcalde_t',{n:'Alcalde',team:'aldea',desc:'x',vote:{weight:2}},()=>{
    const A=[p('m','alcalde_t'),p('b','aldeano'),p('c','aldeano'),p('d','aldeano',true,{novote:true})];
    assert.equal(voteWeight(A[0]),2);
    assert.equal(voteWeight(A[3]),0);
    /* peso total 4: el alcalde solo (2) no alcanza; alcalde + uno (3) sí */
    assert.equal(voteResult({m:1},A).out,false);
    assert.equal(voteResult({m:1,b:1},A).out,true);
    assert.equal(voteResult({m:1,b:1,d:1},A).yes,3);
  });
});

test('lynchOutcome: sobrevivir a la votación solo la primera vez', ()=>{
  withRole('tonto_t',{n:'Tonto',team:'aldea',desc:'x',onLynch:{survive:true,reveal:true,noVote:true}},()=>{
    const o=lynchOutcome(p('t','tonto_t'));
    assert.equal(o.dies,false);
    assert.ok(o.reveal&&o.noVote);
    assert.match(o.text('Tito'),/Tito/);
    assert.equal(lynchOutcome(p('t','tonto_t',true,{spared:true})).dies,true);
  });
  assert.equal(lynchOutcome(p('a','aldeano')).dies,true);
});

test('DAYFX.holy: mata al lobo o al Cura', ()=>{
  const cura=p('c','cura'),lobo=p('l','lobo'),ald=p('x','aldeano');
  assert.equal(DAYFX.holy(cura,lobo).dies,'l');
  assert.equal(DAYFX.holy(cura,ald).dies,'c');
});

/* ---------- Lobby ---------- */

test('setupIssue, buildDeck y roles repetidos', ()=>{
  assert.deepEqual(setupIssue(4,1,[]),{c:'min'});
  assert.deepEqual(setupIssue(6,1,['vidente','doctor','cura','cazador','cupido','nino']),{c:'many'});
  assert.deepEqual(setupIssue(6,3,[]),{c:'half'});
  assert.deepEqual(setupIssue(8,1,['vidente','vidente']),{c:'max',r:'vidente',m:1});
  assert.equal(setupIssue(7,2,['vidente','doctor']),null);
  withRole('hermana_t',{n:'Hermana',team:'aldea',desc:'x',max:3},()=>{
    assert.equal(setupIssue(9,2,['hermana_t','hermana_t','hermana_t']),null);
    assert.deepEqual(deckCount(buildDeck(9,2,['hermana_t','hermana_t'],fixed(0))),{lobo:2,hermana_t:2,aldeano:5});
  });
});

/* ---------- Balance ---------- */

test('balance: suma de pesos del mazo', ()=>{
  assert.equal(weight('aldeano'),1);
  assert.equal(weight('lobo'),-6);
  assert.equal(weight('inexistente'),0);
  /* 2 lobos (-12) + vidente (7) + doctor (4) + 3 aldeanos (3) = 2 */
  assert.equal(balance(['lobo','lobo','vidente','doctor','aldeano','aldeano','aldeano']),2);
});

test('fullDeck, minPlayers y balanceLevel (indicador de equilibrio del lobby)', ()=>{
  assert.deepEqual(fullDeck(6,2,['vidente']),['lobo','lobo','vidente','aldeano','aldeano','aldeano']);
  assert.deepEqual(fullDeck(2,2,['vidente']),['lobo','lobo','vidente']);
  /* Mínimo: 5; una carta por jugador; el bando lobo (con el Esbirro) menos de la mitad. */
  assert.equal(minPlayers(1,['vidente']),5);
  assert.equal(minPlayers(2,['vidente','doctor','cazador','bruja']),6);
  assert.equal(minPlayers(3,['esbirro']),9);
  /* El mínimo siempre pasa la revisión del lobby. */
  for(const [w,sp] of [[1,[]],[2,['esbirro']],[3,['lobo_vidente','esbirro']],[2,['vidente','doctor','cazador','bruja','cupido','nino']]])
    assert.equal(setupIssue(minPlayers(w,sp),w,sp),null,`${w} lobos + ${sp}`);
  assert.equal(balanceLevel(-8),'lobos2');assert.equal(balanceLevel(-4),'lobos1');
  assert.equal(balanceLevel(-3),'par');assert.equal(balanceLevel(3),'par');
  assert.equal(balanceLevel(4),'aldea1');assert.equal(balanceLevel(8),'aldea2');
});

/* ---------- Roles de la primera ampliación ---------- */

test('Alcalde: su voto vale doble', ()=>{
  const A=[p('m','alcalde'),p('a','aldeano'),p('b','aldeano'),p('c','aldeano')];
  assert.equal(voteWeight(A[0]),2);
  assert.equal(voteResult({m:1},A).out,false);
  assert.equal(voteResult({m:1,a:1},A).out,true);
});

test('Tonto del pueblo: sobrevive a la primera votación, revelado y sin voto', ()=>{
  const o=lynchOutcome(p('t','tonto'));
  assert.equal(o.dies,false);
  assert.ok(o.reveal&&o.noVote);
  assert.equal(lynchOutcome(p('t','tonto',true,{spared:true})).dies,true);
});

test('Anciano: resiste el primer ataque y muere con el segundo', ()=>{
  const q=[{type:'kill',t:'v',prio:30,by:'lobo'}];
  const n1=resolveNight(q,{l:'lobo',v:'anciano'});
  assert.deepEqual(n1.resisted,['v']);
  assert.deepEqual(n1.dead,[]);
  assert.deepEqual(resolveNight(q,{l:'lobo',v:'anciano'},n1.hits).dead,[{id:'v',by:'lobo'}]);
});

test('Guardaespaldas: muere en lugar de su protegido y no puede cuidarse a sí mismo', ()=>{
  const r=resolveNight([{type:'guard',t:'v',prio:10,who:['g'],by:'guardaespaldas'},{type:'kill',t:'v',prio:30,by:'lobo'}],{l:'lobo',v:'vidente',g:'guardaespaldas'});
  assert.deepEqual(r.dead,[{id:'g',by:'lobo'}]);
  assert.deepEqual(R.guardaespaldas.night.targets('g',[p('g','guardaespaldas'),p('v','vidente')]).map(x=>x.id),['v']);
});

test('Vidente aprendiz: ve el bando, no el rol', ()=>{
  assert.equal(R.aprendiz.night.reveal,'team');
  assert.equal(R.aprendiz.night.reveal,'team');assert.equal(seen(p('l','lobo')).team,'lobos');
});

test('Bruja: dos pociones, envenena con su propio anuncio', ()=>{
  assert.deepEqual(R.bruja.night.charges,['heal','kill']);
  const r=resolveNight([{type:'kill',t:'x',prio:35,by:'bruja'}],{b:'bruja',x:'aldeano'});
  assert.deepEqual(r.dead,[{id:'x',by:'bruja'}]);
  assert.match(R.bruja.night.killText('Ana'),/envenenado/);
  /* poción de vida = protección de la víctima de los lobos */
  assert.deepEqual(resolveNight([{type:'protect',t:'x',prio:10,by:'bruja'},{type:'kill',t:'x',prio:30,by:'lobo'}],{l:'lobo',x:'aldeano'}).dead,[]);
});

test('Médium: solo puede elegir muertos', ()=>{
  const dead=[p('d','vidente',false)];
  assert.deepEqual(R.medium.night.targets('m',[p('m','medium')],{dead}).map(x=>x.id),['d']);
  assert.deepEqual(R.medium.night.targets('m',[p('m','medium')],{}),[]);
});

test('Detective: compara bandos respetando disfraces', ()=>{
  assert.equal(seen(p('a','aldeano')).team,seen(p('b','vidente')).team);
  assert.notEqual(seen(p('a','aldeano')).team,seen(p('l','lobo')).team);
  /* el Esbirro parece aldeano */
  assert.equal(seen(p('a','aldeano')).team,seen(p('e','esbirro')).team);
});

test('Esbirro: gana con los lobos, no impide que gane la aldea y el agua bendita no lo mata', ()=>{
  assert.equal(winner([p('l','lobo'),p('e','esbirro'),p('a','aldeano')]),'lobos');
  assert.equal(winner([p('l','lobo',false),p('e','esbirro'),p('a','aldeano')]),'aldea');
  assert.equal(winner([p('l','lobo'),p('e','esbirro'),p('a','aldeano'),p('b','aldeano'),p('c','aldeano')]),null);
  assert.equal(DAYFX.holy(p('c','cura'),p('e','esbirro')).dies,'c');
  assert.equal(seen(p('e','esbirro')).role,'aldeano');
});

test('Lobo vidente: ataca con la manada y además investiga en su turno', ()=>{
  assert.ok(actsIn('lobo_vidente','lobo'));
  assert.ok(actsIn('lobo_vidente','lobo_vidente'));
  assert.equal(stepCfg('lobo_vidente','lobo'),R.lobo.night);
  assert.equal(stepCfg('lobo_vidente','lobo_vidente').effect,'inspect');
  assert.deepEqual(nightSteps(new Set(['lobo','lobo_vidente']),2),['lobo','lobo_vidente']);
  assert.equal(DAYFX.holy(p('c','cura'),p('w','lobo_vidente')).dies,'w');
});

test('Asesino en serie: inmune a los lobos, bloquea la victoria de los demás y gana con un rival', ()=>{
  assert.deepEqual(resolveNight([{type:'kill',t:'k',prio:30,by:'lobo'}],{l:'lobo',k:'asesino'}).dead,[]);
  assert.deepEqual(resolveNight([{type:'kill',t:'l',prio:32,by:'asesino'}],{l:'lobo',k:'asesino'}).dead,[{id:'l',by:'asesino'}]);
  assert.equal(winner([p('k','asesino'),p('l','lobo'),p('a','aldeano')]),null);
  assert.equal(winner([p('k','asesino'),p('a','aldeano')]),'asesino');
  assert.equal(winner([p('k','asesino',false),p('a','aldeano')]),'aldea');
});

test('Curtidor: gana si lo eliminan por votación; si no, no impide nada', ()=>{
  assert.equal(winner([p('t','curtidor',false,{lynched:true}),p('l','lobo'),p('a','aldeano'),p('b','aldeano')]),'curtidor');
  assert.equal(winner([p('t','curtidor'),p('a','aldeano')]),'aldea');
  assert.equal(winner([p('t','curtidor',false),p('a','aldeano')]),'aldea');
});

test('Perro lobo y Doble: actúan solo la primera noche, antes que todos', ()=>{
  const present=new Set(['perro','doble','lobo','cupido']);
  assert.deepEqual(nightSteps(present,1),['doble','perro','cupido','lobo']);
  assert.deepEqual(nightSteps(present,2),['lobo']);
  assert.deepEqual(R.perro.night.options.map(o=>o.role),['aldeano','lobo']);
});

test('setupIssue cuenta todo el bando de los lobos', ()=>{
  assert.deepEqual(setupIssue(6,2,['esbirro']),{c:'half'});
  assert.equal(setupIssue(7,2,['esbirro']),null);
});

test('validChoice: la mesa rechaza elecciones que la pantalla no ofrece', ()=>{
  const A=['a','b','c','d'].map(id=>({id,alive:true})),dead=[{id:'x',alive:false}];
  const lobo=stepCfg('lobo','lobo');
  assert.ok(validChoice(lobo,'c','a',A,{mates:['b']}));
  assert.ok(!validChoice(lobo,'b','a',A,{mates:['b']}),'atacar a un compañero de manada');
  assert.ok(!validChoice(lobo,'a','a',A,{mates:['b']}),'atacarse a sí mismo');
  assert.ok(!validChoice(lobo,'x','a',A,{mates:['b']}),'atacar a un muerto');
  assert.ok(!validChoice(lobo,'zzz','a',A,{}),'id inventado');
  assert.ok(!validChoice(lobo,['c','d'],'a',A,{}),'dos objetivos donde va uno');
  assert.ok(validChoice(lobo,'none','a',A,{}));
  const doc=stepCfg('doctor','doctor');
  assert.ok(validChoice(doc,'a','a',A,{}),'el Doctor puede protegerse');
  assert.ok(!validChoice(doc,'c','a',A,{noRepeat:true,last:'c'}),'repetir con la regla activada');
  const cup=stepCfg('cupido','cupido');
  assert.ok(validChoice(cup,['a','c'],'a',A,{}));
  assert.ok(validChoice(cup,{0:'a',1:'c'},'a',A,{}),'como llega de la base de datos');
  assert.ok(!validChoice(cup,['c','c'],'a',A,{}),'la misma persona dos veces');
  assert.ok(!validChoice(cup,'c','a',A,{}),'uno solo');
  const bru=stepCfg('bruja','bruja');
  assert.ok(validChoice(bru,'heal','a',A,{},{victim:'c'}));
  assert.ok(!validChoice(bru,'heal','a',A,{},{victim:'c',spent:{heal:true}}),'poción de vida gastada');
  assert.ok(!validChoice(bru,'heal','a',A,{},{}),'sin víctima no hay a quién curar');
  assert.ok(!validChoice(bru,'c','a',A,{},{spent:{kill:true}}),'poción de muerte gastada');
  const med=stepCfg('medium','medium');
  assert.ok(validChoice(med,'x','a',A,{dead}));
  assert.ok(!validChoice(med,'c','a',A,{dead}),'el Médium solo consulta muertos');
  const perro=stepCfg('perro','perro');
  assert.ok(validChoice(perro,perro.options[0].id,'a',A,{}));
  assert.ok(!validChoice(perro,'lobo','a',A,{}),'opción inventada');
  assert.ok(!validChoice(null,'c','a',A,{}),'quien no actúa en este turno');
});

test('deathChain: si linchan al Curtidor, su amante Cazador no dispara', async ()=>{
  const ps=[...love(p('t','curtidor'),p('h','cazador')),p('w','lobo'),p('v','aldeano')];
  let shotCalled=false;
  const r=await deathChain(ps,[{id:'t',cause:'lynch'}],{shoot:()=>{shotCalled=true;return 'w'}});
  assert.deepEqual(r.dead,['t','h']);
  assert.equal(shotCalled,false);
  assert.deepEqual(r.shots,[]);
});

test('Masón: hasta 3 copias y se conocen entre sí', ()=>{
  assert.equal(maxCopies('mason'),3);
  assert.equal(setupIssue(7,1,['mason','mason','mason']),null);
  assert.deepEqual(setupIssue(8,1,['mason','mason','mason','mason']),{c:'max',r:'mason',m:3});
  const ps=[p('a','mason'),p('b','mason'),p('c','aldeano')];
  assert.deepEqual(kinOf(ps,ps[0]),['b']);
  assert.deepEqual(kinOf(ps,ps[1]),['a']);
});

test('Tabernero: bloquea acciones posteriores y no puede repetir objetivo', ()=>{
  const A=[p('t','tabernero'),p('w','lobo'),p('v','vidente')];
  assert.deepEqual(nightSteps(new Set(['doble','cupido','tabernero','lobo','vidente']),1),['doble','cupido','tabernero','lobo','vidente']);
  assert.deepEqual(R.tabernero.night.targets('t',A,{last:'w'}).map(x=>x.id),['v']);
  const q=[{type:'block',t:'w',prio:1,by:'tabernero',who:['t']}];
  assert.ok(isBlocked(q,['w']));
  assert.ok(!isBlocked(q,['w','v']));
});

test('Niño salvaje: al morir su modelo se convierte en Lobo', async ()=>{
  const ps=[p('ns','nino_salvaje',true,{links:{mentor:'m'}}),p('m','aldeano'),p('w','lobo'),p('v','aldeano')];
  assert.equal(nightSteps(new Set(['doble','nino_salvaje','cupido','lobo']),1)[1],'nino_salvaje');
  assert.deepEqual(nightSteps(new Set(['nino_salvaje','lobo']),2),['lobo']);
  const r=await deathChain(ps,[{id:'m',cause:'night'}]);
  assert.deepEqual(r.dead,['m']);
  assert.deepEqual(r.converted,[{id:'ns',role:'lobo',type:'mentor'}]);
});

test('Silenciador: deja sin voto a un vivo, no repite y no bloquea victoria de la aldea', ()=>{
  const A=[p('s','silenciador'),p('a','aldeano'),p('b','aldeano')];
  assert.deepEqual(R.silenciador.night.targets('s',A,{last:'a'}).map(x=>x.id),['b']);
  const res=resolveNight([
    {type:'silence',t:'a',prio:15,by:'silenciador',who:['s']},
    {type:'silence',t:'b',prio:15,by:'silenciador',who:['s']},
    {type:'kill',t:'b',prio:30,by:'lobo',who:['w']}
  ],{s:'silenciador',a:'aldeano',b:'aldeano',w:'lobo'});
  assert.deepEqual(res.silenced,['a']);
  assert.equal(winner([p('s','silenciador'),p('a','aldeano'),p('b','aldeano')]),'aldea');
  assert.equal(DAYFX.holy(p('c','cura'),p('s','silenciador')).dies,'c');
});

test('deathChain: un Cazador retirado por abandono no dispara', async ()=>{
  const ps=[p('h','cazador'),p('w','lobo'),p('v','aldeano')];
  let shotCalled=false;
  const r=await deathChain(ps,[{id:'h',cause:'drop'}],{shoot:()=>{shotCalled=true;return 'w'}});
  assert.deepEqual(r.dead,['h']);
  assert.equal(shotCalled,false);
  assert.deepEqual(r.shots,[]);
});

test('encodeDeck y parseDeck: codifican y validan mazos compartidos', ()=>{
  const s=encodeDeck(2,{vidente:1,doctor:1,mason:3,inventado:2},'Clase 3B');
  assert.equal(s,'2.doctor,vidente,mason:3~Clase 3B');
  assert.deepEqual(parseDeck(s),{wolves:2,roles:{doctor:1,vidente:1,mason:3},name:'Clase 3B'});
  assert.deepEqual(parseDeck('1.'),{wolves:1,roles:{},name:''});
  assert.deepEqual(parseDeck('2.mason:9,inventado:1'),{wolves:2,roles:{mason:3},name:''});
  assert.equal(parseDeck('0.vidente'),null);
  assert.equal(parseDeck('abc'),null);
});

test('Lobo cachorro: actúa con la manada y al morir activa frenzy', async ()=>{
  assert.ok(actsIn('lobo_cachorro','lobo'));
  assert.equal(DAYFX.holy(p('c','cura'),p('lc','lobo_cachorro')).dies,'lc');
  let fired=false;
  const r=await deathChain([p('lc','lobo_cachorro'),p('w','lobo'),p('v','aldeano')],[{id:'lc',cause:'lynch'}],{frenzy:()=>{fired=true}});
  assert.equal(fired,true);
  assert.deepEqual(r.frenzy,['lc']);
  const rDrop=await deathChain([p('lc','lobo_cachorro'),p('w','lobo')],[{id:'lc',cause:'drop'}]);
  assert.equal(rDrop.frenzy,undefined);
});

test('Flautista: encanta vivos, admite 1 objetivo si solo queda uno y gana cuando todos los demás están encantados', ()=>{
  const A=[p('f','flautista'),p('a','aldeano'),p('b','lobo')];
  assert.deepEqual(R.flautista.night.targets('f',A,{charmed:['a']}).map(x=>x.id),['b']);
  assert.ok(validChoice(R.flautista.night,'b','f',A,{charmed:['a']}));
  assert.ok(validChoice(R.flautista.night,['a','b'],'f',A,{}));
  const res=resolveNight([
    {type:'charm',t:['a','b'],prio:20,by:'flautista',who:['f']},
    {type:'kill',t:'a',prio:30,by:'lobo',who:['b']}
  ],{f:'flautista',a:'aldeano',b:'lobo'});
  assert.deepEqual(res.charmed,['b']);
  assert.equal(winner([p('f','flautista'),p('a','aldeano',true,{charmed:true}),p('b','lobo',true,{charmed:false})]),null);
  assert.equal(winner([p('f','flautista'),p('a','aldeano',true,{charmed:true}),p('b','lobo',true,{charmed:true})]),'flautista');
});

test('nightSteps con safeFirst: omite ataques en la noche 1 y los incluye en la noche 2', ()=>{
  const present=new Set(['cupido','vidente','lobo','lobo_alfa','bruja','asesino','piromano']);
  const n1=nightSteps(present,1,{safeFirst:true});
  assert.ok(n1.includes('cupido')&&n1.includes('vidente')&&n1.includes('piromano'));
  assert.ok(!n1.includes('lobo')&&!n1.includes('lobo_alfa')&&!n1.includes('bruja')&&!n1.includes('asesino'));
  const n2=nightSteps(present,2,{safeFirst:true});
  assert.ok(n2.includes('lobo')&&n2.includes('lobo_alfa')&&n2.includes('bruja')&&n2.includes('asesino'));
});

test('Lobo alfa: infecta a la víctima en lugar de matarla, y respeta al Doctor', ()=>{
  assert.ok(actsIn('lobo_alfa','lobo'));
  assert.ok(validChoice(R.lobo_alfa.night,'bite','la',[p('la','lobo_alfa'),p('v','aldeano')],{},{victim:'v'}));
  assert.equal(validChoice(R.lobo_alfa.night,'bite','la',[p('la','lobo_alfa'),p('v','aldeano')],{},{victim:null}),false);
  const r=resolveNight([
    {type:'kill',t:'v',prio:30,by:'lobo',who:['la']},
    {type:'bite',t:'v',prio:29,by:'lobo_alfa',who:['la']}
  ],{la:'lobo_alfa',v:'aldeano'});
  assert.deepEqual(r.dead,[]);
  assert.deepEqual(r.converted,['v']);
  assert.equal(r.roles.v,'lobo');
  const prot=resolveNight([
    {type:'protect',t:'v',prio:10,by:'doctor',who:['d']},
    {type:'bite',t:'v',prio:29,by:'lobo_alfa',who:['la']},
    {type:'kill',t:'v',prio:30,by:'lobo',who:['la']}
  ],{la:'lobo_alfa',d:'doctor',v:'aldeano'});
  assert.deepEqual(prot.converted,[]);
  assert.deepEqual(prot.dead,[]);
  assert.equal(prot.roles.v,'aldeano');
});

test('Pirómano: rocía jugadores, los incendia a todos a la vez y gana con <= 2 vivos', ()=>{
  const A=[p('pr','piromano'),p('a','aldeano'),p('b','lobo')];
  assert.equal(validChoice(R.piromano.night,'ignite','pr',A,{doused:[]}),false);
  assert.ok(validChoice(R.piromano.night,'ignite','pr',A,{doused:['a']}));
  const r1=resolveNight([{type:'douse',t:'a',prio:22,by:'piromano',who:['pr']}],{pr:'piromano',a:'aldeano',b:'lobo'});
  assert.deepEqual(r1.doused,['a']);
  assert.equal(r1.ignited,false);
  const r2=resolveNight([{type:'ignite',t:['a','b'],prio:33,by:'piromano',who:['pr']}],{pr:'piromano',a:'aldeano',b:'lobo'});
  assert.equal(r2.ignited,true);
  assert.deepEqual(r2.dead.map(x=>x.id),['a','b']);
  assert.equal(winner([p('pr','piromano'),p('a','aldeano')]),'piromano');
});

test('Verdugo: gana si linchan a su objetivo y se convierte en Curtidor si muere por otra causa', async ()=>{
  const ps1=[p('vd','verdugo',true,{links:{target:'a'}}),p('a','aldeano'),p('w','lobo'),p('b','aldeano')];
  const rLynch=await deathChain(ps1,[{id:'a',cause:'lynch'}]);
  assert.deepEqual(rLynch.converted,[]);
  const afterLynch=ps1.map(x=>x.id==='a'?{...x,alive:false,lynched:true}:x);
  assert.equal(winner(afterLynch),'verdugo');
  const rNight=await deathChain(ps1,[{id:'a',cause:'night'}]);
  assert.deepEqual(rNight.converted,[{id:'vd',role:'curtidor',type:'target'}]);
});
