/* Pruebas del motor. Se corren desde la carpeta del proyecto con:  node --test tests/engine.test.mjs  */
import test from 'node:test';
import assert from 'node:assert/strict';
import {R,specials,actsIn,nightSteps,tally,unanimous,resolveNight,DAYFX,winner,voteResult,checkSetup,buildDeck,deckCount} from '../engine.js';

const p=(id,role,alive=true,extra={})=>({id,role,alive,...extra});
const fixed=v=>()=>v;

test('todas las fichas tienen nombre, ícono, descripción y equipo', ()=>{
  for(const [k,r] of Object.entries(R)){
    assert.ok(r.n&&r.ic&&r.desc,`${k} incompleta`);
    assert.ok(['aldea','lobos'].includes(r.team),`${k} sin equipo válido`);
    if(r.night){assert.equal(typeof r.night.targets,'function',`${k} sin targets`);assert.ok(r.night.call&&r.night.ask,`${k} sin textos`)}
  }
});

test('specials excluye lobo y aldeano', ()=>{
  const s=specials();
  assert.ok(!s.includes('lobo')&&!s.includes('aldeano'));
  assert.ok(s.includes('vidente')&&s.includes('cura'));
});

test('nightSteps: orden de llamada y Cupido solo la primera noche', ()=>{
  const present=new Set(['lobo','vidente','cupido','doctor','aldeano']);
  assert.deepEqual(nightSteps(present,1),['cupido','lobo','doctor','vidente']);
  assert.deepEqual(nightSteps(present,2),['lobo','doctor','vidente']);
  assert.deepEqual(nightSteps(new Set(['lobo','aldeano']),1),['lobo']);
});

test('actsIn: cada rol actúa en su propio turno', ()=>{
  assert.ok(actsIn('lobo','lobo'));
  assert.ok(!actsIn('aldeano','lobo'));
  assert.ok(!actsIn('vidente','lobo'));
});

test('targets: los lobos no pueden elegirse entre ellos', ()=>{
  const A=[p('a','lobo'),p('b','lobo'),p('c','aldeano'),p('d','vidente')];
  assert.deepEqual(R.lobo.night.targets('a',A,{mates:['b']}).map(x=>x.id),['c','d']);
});

test('targets: el Doctor no repite si la regla está activa', ()=>{
  const A=[p('a','doctor'),p('b','aldeano'),p('c','aldeano')];
  assert.deepEqual(R.doctor.night.targets('a',A,{noRepeat:true,last:'b'}).map(x=>x.id),['a','c']);
  assert.deepEqual(R.doctor.night.targets('a',A,{noRepeat:false,last:'b'}).map(x=>x.id),['a','b','c']);
});

test('targets: la Vidente no se investiga a sí misma', ()=>{
  const A=[p('a','vidente'),p('b','lobo')];
  assert.deepEqual(R.vidente.night.targets('a',A).map(x=>x.id),['b']);
});

test('tally: gana la mayoría y el empate se decide al azar', ()=>{
  assert.equal(tally(['x','x','y']),'x');
  assert.equal(tally(['x','y'],fixed(0)),'x');
  assert.equal(tally(['x','y'],fixed(.99)),'y');
  assert.deepEqual(tally([['a','b']]),['a','b']);
  assert.ok(unanimous(['x','x']));
  assert.ok(!unanimous(['x','y']));
  assert.ok(!unanimous([]));
});

test('resolveNight: el Doctor salva a la víctima de los lobos', ()=>{
  const r=resolveNight([{type:'kill',t:'c',prio:30},{type:'protect',t:'c',prio:10}],{a:'lobo',c:'aldeano'});
  assert.deepEqual(r.dead,[]);
  assert.deepEqual(r.saved,['c']);
});

test('resolveNight: sin protección, la víctima muere', ()=>{
  const r=resolveNight([{type:'kill',t:'c',prio:30},{type:'protect',t:'a',prio:10}],{a:'lobo',c:'aldeano'});
  assert.deepEqual(r.dead,['c']);
});

test('resolveNight: el Humano maldito se convierte en vez de morir', ()=>{
  const r=resolveNight([{type:'kill',t:'h',prio:30}],{a:'lobo',h:'humano'});
  assert.deepEqual(r.dead,[]);
  assert.deepEqual(r.converted,['h']);
  assert.equal(r.roles.h,'lobo');
});

test('resolveNight: el intercambio se aplica antes del ataque', ()=>{
  /* h era Humano maldito y lo intercambian con x: ahora h es aldeano y muere; x pasa a ser humano. */
  const r=resolveNight([{type:'kill',t:'h',prio:30},{type:'swap',t:['h','x'],prio:5}],{a:'lobo',h:'humano',x:'aldeano'});
  assert.deepEqual(r.swaps,[['h','x']]);
  assert.equal(r.roles.x,'humano');
  assert.deepEqual(r.dead,['h']);
  assert.deepEqual(r.converted,[]);
});

test('resolveNight: no se intercambia con un muerto', ()=>{
  const r=resolveNight([{type:'swap',t:['a','zz'],prio:5}],{a:'lobo',b:'aldeano'});
  assert.deepEqual(r.swaps,[]);
  assert.equal(r.roles.a,'lobo');
});

test('DAYFX.holy: mata al lobo o al Cura', ()=>{
  const cura=p('c','cura'),lobo=p('l','lobo'),ald=p('x','aldeano');
  assert.equal(DAYFX.holy(cura,lobo).dies,'l');
  assert.equal(DAYFX.holy(cura,ald).dies,'c');
  assert.match(DAYFX.holy(cura,lobo).text('Leo'),/agua bendita/);
});

test('winner: aldea, lobos, amantes y partida en curso', ()=>{
  assert.equal(winner([p('a','aldeano'),p('b','vidente'),p('c','lobo',false)]),'aldea');
  assert.equal(winner([p('a','aldeano'),p('b','lobo')]),'lobos');
  assert.equal(winner([p('a','aldeano'),p('b','vidente'),p('c','lobo')]),null);
  assert.equal(winner([p('a','aldeano',true,{lover:'b'}),p('b','lobo',true,{lover:'a'})]),'amantes');
});

test('winner: un humano convertido cuenta como lobo', ()=>{
  /* tras la conversión su rol es lobo */
  assert.equal(winner([p('a','aldeano'),p('h','lobo')]),'lobos');
});

test('voteResult: hace falta mayoría absoluta de los vivos', ()=>{
  assert.deepEqual(voteResult({a:1,b:1,c:0},5),{yes:2,no:1,miss:2,out:false});
  assert.equal(voteResult({a:1,b:1,c:1},5).out,true);
  assert.equal(voteResult({a:1,b:1},4).out,false);
});

test('checkSetup y buildDeck', ()=>{
  assert.match(checkSetup(4,1,[]),/al menos 5/);
  assert.match(checkSetup(6,1,['vidente','doctor','cura','cazador','cupido','nino']),/más roles/);
  assert.match(checkSetup(6,3,[]),/menos de la mitad/);
  assert.equal(checkSetup(7,2,['vidente','doctor']),null);
  const d=buildDeck(7,2,['vidente','doctor'],fixed(0));
  assert.equal(d.length,7);
  assert.deepEqual(deckCount(d),{lobo:2,vidente:1,doctor:1,aldeano:3});
});
