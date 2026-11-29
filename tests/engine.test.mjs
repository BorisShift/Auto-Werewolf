/* Pruebas del motor. Se corren desde la carpeta del proyecto con:  node --test tests/engine.test.mjs  */
import test from 'node:test';
import assert from 'node:assert/strict';
import {R,LINKS,WINS,specials,maxCopies,actsIn,nightSteps,tally,unanimous,isBlocked,seen,resolveNight,
  deathAction,partnerEffects,kinOf,DAYFX,winner,voteWeight,voteResult,lynchOutcome,setupIssue,buildDeck,deckCount,weight,balance,
  stepCfg,validChoice,fullDeck,minPlayers,balanceLevel} from '../engine.js';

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
