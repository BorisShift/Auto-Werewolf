/* Pruebas de idiomas: que no falte ninguna traducción y que los mensajes de la mesa se armen en los dos idiomas. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {R,LINKS,WINS} from '../engine.js';
import {setLang,RT,M,mk,winText,setupText,T,_test} from '../i18n.js';
const {MSG,LINES,ROLES_EN}=_test;

test('cada rol tiene su ficha en inglés, con los mismos campos de texto', ()=>{
  for(const k of Object.keys(R)){
    const e=ROLES_EN[k];assert.ok(e,`${k} sin inglés`);
    for(const f of ['n','abbr','desc','how'])assert.ok(e[f],`${k} sin ${f} en inglés`);
    assert.equal(e.cases.length,R[k].cases.length,`${k}: distinta cantidad de casos especiales`);
    if(R[k].night){
      for(const f of ['call','ask','chron'])assert.ok(e.night&&e.night[f],`${k} sin night.${f} en inglés`);
      if(R[k].night.killText)assert.equal(typeof e.night.killText,'function',`${k} sin killText en inglés`);
      if(R[k].night.options)assert.equal(e.night.options.length,R[k].night.options.length,`${k}: opciones sin traducir`);
    }
    if(R[k].day)for(const f of ['label','ask','chron'])assert.ok(e.day&&e.day[f],`${k} sin day.${f} en inglés`);
    if(R[k].win)assert.ok(e.win&&e.win.text,`${k} sin texto de victoria en inglés`);
    if(R[k].onLynch&&R[k].onLynch.text)assert.ok(e.onLynch&&e.onLynch.text,`${k} sin texto de votación en inglés`);
  }
});

test('RT conserva la lógica del motor y cambia solo los textos', ()=>{
  setLang('en');
  assert.equal(RT('lobo').n,'Werewolf');
  assert.equal(RT('lobo').night.targets,R.lobo.night.targets);
  assert.equal(RT('lobo').night.prio,R.lobo.night.prio);
  assert.equal(RT('perro').night.options[1].label,'Join the werewolves');
  assert.equal(RT('perro').night.options[1].role,'lobo');
  setLang('es');
  assert.equal(RT('lobo').n,'Lobo');
});

test('mismas claves de mensajes y misma cantidad de frases en los dos idiomas', ()=>{
  assert.deepEqual(Object.keys(MSG.en).sort(),Object.keys(MSG.es).sort());
  for(const g of ['night','dawn','dead','none','debate'])assert.equal(LINES.en[g].length,LINES.es[g].length,g);
  for(const w of Object.keys(LINES.es.win))assert.equal(LINES.en.win[w].length,LINES.es.win[w].length,w);
});

test('los mensajes de la mesa se arman en el idioma de cada celular', ()=>{
  const m=[mk('kill',{by:'lobo',n:'Ana'}),mk('was',{r:'vidente'})];
  setLang('es');assert.equal(M(m),'Ana fue devorado por los lobos. Era Vidente.');
  setLang('en');assert.equal(M(m),'Ana was devoured by the werewolves. They were the Seer.');
  assert.equal(M(mk('insp',{n:'Leo',r:'lobo'})),'Leo is a Werewolf.');
  assert.equal(M(mk('chron',{r:'cupido',t:['Ana','Beto']})),'Cupid made Ana and Beto lovers.');
  assert.equal(M(mk('chron',{r:'perro',o:'lobos'})),'The Wolf Dog chose: Join the werewolves.');
  assert.equal(M(mk('open',{r:'lobo'})),'Werewolves, open your eyes.');
  setLang('es');
  assert.equal(M(mk('open',{r:'lobo'})),'Lobos, abran los ojos.');
  assert.equal(M(mk('close',{r:'vidente'})),'Vidente, cierra los ojos.');
  assert.equal(M(mk('chron',{r:'cupido',t:['Ana','Beto']})),'Cupido unió a Ana y Beto como amantes.');
  assert.equal(M(mk('mates',{})),'Tus compañeros: ninguno.');
  assert.equal(M('texto suelto'),'texto suelto');
  /* Firebase devuelve las listas como objetos con claves numéricas cuando les falta algún elemento. */
  assert.equal(M({0:mk('nodeath')}),'Esta noche no murió nadie.');
});

test('todas las claves de mensaje se pueden armar sin errores', ()=>{
  const p={r:'lobo',by:'lobo',n:'Ana',s:'Beto',a:'Ana',b:'Beto',g:'night',i:0,l:'love',t:['Ana'],o:'aldea',e:'holy',w:'aldea',y:1,no:2,m:1,p:'night',same:true,out:true};
  for(const lang of ['es','en']){
    setLang(lang);
    for(const k of Object.keys(MSG[lang]))assert.ok(M({...p,k,...(k==='dchron'?{r:'cura'}:{})}).length>0,`${lang}: ${k} vacío`);
  }
  setLang('es');
});

test('victorias, vínculos y errores del lobby en inglés', ()=>{
  setLang('en');
  for(const w of Object.keys(WINS))assert.ok(!/ganado/.test(winText(w)),w);
  assert.equal(winText('asesino'),'The serial killer wins.');
  assert.equal(setupText({c:'max',r:'vidente',m:1}),'Seer allows at most 1.');
  assert.equal(T('Iniciar partida'),'Start game');
  assert.equal(T('Votación contra {n}',{n:'Ana'}),'Vote against Ana');
  assert.ok(M(mk('notice',{l:'love'})).startsWith("Cupid's arrows"));
  setLang('es');
  assert.equal(T('Votación contra {n}',{n:'Ana'}),'Votación contra Ana');
  assert.equal(M(mk('notice',{l:'love'})),LINKS.love.notice);
});

test('el trato elegido (jugador / jugadora) cambia la narración en los dos idiomas', ()=>{
  setLang('es');
  assert.equal(M(mk('lynched',{n:'Ana',g:'f'})),'Ana fue eliminada por votación.');
  assert.equal(M(mk('lynched',{n:'Beto',g:'m'})),'Beto fue eliminado por votación.');
  assert.equal(M(mk('lynched',{n:'Dani'})),'Dani fue eliminado por votación.');
  assert.equal(M(mk('kill',{by:'lobo',n:'Ana',g:'f'})),'Ana fue devorada por los lobos.');
  assert.equal(M(mk('kill',{by:'asesino',n:'Ana',g:'f'})),'Ana fue asesinada.');
  assert.equal(M(mk('kill',{by:'bruja',n:'Ana',g:'f'})),'Ana murió envenenada.');
  assert.equal(M(mk('immune',{n:'Ana',g:'f'})),'Ana fue atacada, pero el ataque no le hizo nada.');
  setLang('en');
  assert.equal(M(mk('hunt',{n:'Ana',r:'cazador',g:'f',s:30})),'Ana was the Hunter. She has 30 seconds to choose who to take with her.');
  assert.equal(M(mk('hunt',{n:'Beto',r:'cazador',g:'m'})),'Beto was the Hunter. Now he chooses who to take with him.');
  assert.equal(M(mk('hunt',{n:'Dani',r:'cazador',s:30})),'Dani was the Hunter. They have 30 seconds to choose who to take with them.');
  assert.equal(M(mk('was',{r:'lobo',g:'f'})),'She was a Werewolf.');
  assert.equal(M(mk('was',{r:'lobo'})),'They were a Werewolf.');
  assert.equal(M(mk('spare',{r:'tonto',n:'Ana',g:'f'})),'At the last moment the village takes pity on Ana: she survives, but she can no longer vote.');
  assert.equal(M(mk('inspT',{n:'Beto',t:'solo',g:'m'})),'Beto plays on his own.');
  setLang('es');
});

test('las fichas en español se adaptan a quien eligió "jugadora"', async ()=>{
  const {setGender}=await import('../i18n.js');
  setLang('es');setGender('f');
  assert.match(RT('asesino').desc,/^Jugás sola\. .*quedás última/);
  assert.match(RT('curtidor').desc,/^Estás harta/);
  assert.match(RT('tonto').cases[0],/^Quedás revelada/);
  setGender('');
  assert.match(RT('asesino').desc,/^Jugás solo\./);
});

test('con "jugadora", el rol que nombra a una persona va en femenino (solo en español)', async ()=>{
  const {rn}=await import('../i18n.js');
  setLang('es');
  assert.equal(M(mk('hunt',{n:'Ana',r:'cazador',g:'f'})),'Ana era Cazadora. Ahora elige a quién llevarse consigo.');
  assert.equal(M(mk('was',{r:'lobo',g:'f'})),'Era Loba.');
  assert.equal(M(mk('deal',{n:'Ana',r:'aldeano',g:'f'})),'Ana: Aldeana');
  assert.equal(M(mk('swapnote',{r:'asesino',g:'f'})),'Tu rol cambió. Ahora sos Asesina en serie.');
  assert.equal(M(mk('was',{r:'lobo'})),'Era Lobo.');
  assert.equal(M(mk('was',{r:'vidente',g:'f'})),'Era Vidente.');
  assert.equal(rn('cazador'),'Cazador');
  setLang('en');
  assert.equal(rn('cazador','f'),'Hunter');
  setLang('es');
});

test('Brujo, y los anuncios de votación en los dos idiomas', ()=>{
  setLang('es');
  assert.equal(M(mk('was',{r:'bruja',g:'m'})),'Era Brujo.');
  assert.equal(M(mk('was',{r:'bruja',g:'f'})),'Era Bruja.');
  assert.equal(M(mk('was',{r:'bruja'})),'Era Bruja.');
  assert.equal(M(mk('vcall',{o:'Ana',t:'Beto'})),'Ana abre una votación contra Beto. ¿Alguien la secunda?');
  setLang('en');
  assert.equal(M(mk('was',{r:'bruja',g:'m'})),'He was the Witch.');
  assert.equal(M(mk('vopen',{t:'Beto'})),'The vote against Beto is open. Everyone, vote now.');
  setLang('es');
});

test('Cupido va sin artículo en inglés', ()=>{
  setLang('en');
  assert.equal(M(mk('insp',{n:'Dani',r:'cupido'})),'Dani is Cupid.');
  assert.equal(M(mk('insp',{n:'Dani',r:'vidente'})),'Dani is the Seer.');
  setLang('es');
});
