/* ============================================================
   Guía interactiva y glosario de roles (accesible desde el inicio).
   Tres secciones: ¿Qué es Werewolf?, Cómo usar Auto-Werewolf y Glosario filtrable.
   ============================================================ */
import {R} from "./engine.js";
import {LANG,T,RT,teamName} from "./i18n.js";
import {esc,emb,on} from "./state.js";
import {ic} from "./ui.js";

const GUIDE={
  es:{
    title:'Guía y catálogo de roles',
    sub:'Aprendé cómo se juega a Werewolf, cómo usar la app y consultá los 31 roles.',
    tabs:[
      {id:'game',ic:'moon',label:'¿Qué es Werewolf?'},
      {id:'app',ic:'sliders',label:'Cómo usar la app'},
      {id:'roles',ic:'cards',label:'Glosario de roles'}
    ],
    game:`
      <div class="gsec">
        <p class="eyebrow">El juego</p>
        <h3>¿De qué trata Werewolf?</h3>
        <p><b>Werewolf</b> (también conocido como <i>Los Hombres Lobo de Castronegro</i> o <i>Mafia</i>) es un juego de <b>deducción social en grupo</b> para 5 o más jugadores. Al comienzo de la partida, cada persona recibe en secreto un rol que pertenece a un bando. Nadie sabe quién es quién… salvo los lobos, que se conocen entre sí.</p>
        <p>La partida alterna entre <b>Noches</b> (donde todos cierran los ojos y los roles especiales actúan en silencio) y <b>Días</b> (donde el pueblo despierta, descubre qué ocurrió y debate cara a cara para decidir a quién eliminar por votación).</p>
      </div>

      <div class="gsec">
        <p class="eyebrow">Bandos y objetivos</p>
        <h3>¿Cómo se gana?</h3>
        <div class="gcards">
          <div class="gmini">
            <span class="gtag aldea">Aldea</span>
            <b>Descubrir a los impostores</b>
            <p>Gana cuando no queda con vida ningún lobo de la manada ni ningún rol solitario peligroso. La mayoría son aldeanos sin poder, pero cuentan con investigadores, protectores y aliados clave.</p>
          </div>
          <div class="gmini">
            <span class="gtag lobos">Lobos</span>
            <b>Cazar sin ser descubiertos</b>
            <p>Cada noche eligen una víctima en secreto; de día fingen ser inocentes. Ganan cuando su bando (incluidos aliados como el Esbirro o Silenciador) iguala o supera la mitad de los vivos y no queda ningún solitario vivo.</p>
          </div>
          <div class="gmini">
            <span class="gtag solo">Solitarios y Neutrales</span>
            <b>Jugar su propia partida</b>
            <p>Los <b>solitarios</b> (Asesino en serie, Pirómano, Flautista) impiden que ganen los demás mientras viven y buscan su propia victoria. Los <b>neutrales</b> (Curtidor, Verdugo) ganan al instante si cumplen su objetivo específico.</p>
          </div>
          <div class="gmini">
            <span class="gtag love">Amantes</span>
            <b>Sobrevivir juntos</b>
            <p>Si Cupido enamora a dos jugadores de <b>bandos distintos</b>, forman su propio dúo: si uno muere, el otro muere de amor; si quedan los dos solos con vida, ganan los amantes.</p>
          </div>
        </div>
      </div>

      <div class="gsec">
        <p class="eyebrow">Ritmo de la partida</p>
        <h3>El ciclo Noche y Día</h3>
        <ol class="gsteps">
          <li><b>Reparto secreto:</b> cada jugador mira su rol sin que nadie vea su pantalla.</li>
          <li><b>La Noche:</b> todos cierran los ojos. El narrador va llamando por orden a los roles activos (primero los de primera noche como Doble, Perro lobo, Niño salvaje o Cupido; luego bloqueos, ataques de la manada, protecciones, investigaciones y solitarios).</li>
          <li><b>El Amanecer:</b> todos abren los ojos. Se revelan los eliminados de la noche (y su causa de muerte) y los jugadores revisan si tienen novedades privadas en su carta.</li>
          <li><b>El Día (Debate y Votación):</b> el pueblo conversa libremente, acusa, se defiende y contrasta pistas. Cualquiera puede pedir una votación contra un sospechoso; si otra persona la secunda, todos votan <i>A favor</i> o <i>En contra</i>. Para eliminar a alguien hace falta <b>mayoría absoluta</b> de los votos vivos.</li>
          <li><b>Volver a dormir:</b> cuando terminan de debatir o votar, el pueblo pasa a la siguiente noche hasta que un bando cumpla su condición de victoria.</li>
        </ol>
      </div>

      <div class="gsec">
        <p class="eyebrow">Reglas de oro</p>
        <h3>Consejos para jugadores nuevos</h3>
        <ul class="glist-b">
          <li><b>Tu carta es estrictamente secreta:</b> podés decir en voz alta el rol que quieras (sea verdad o mentira), pero nunca muestres tu pantalla para demostrarlo.</li>
          <li><b>Los muertos no hablan:</b> si te eliminan, seguí la partida en silencio absoluto, sin gestos, miradas ni comentarios que delaten a nadie.</li>
          <li><b>Mentir y farolear es parte del juego:</b> los lobos necesitan inventar coartadas, y a veces un rol importante de la aldea prefiere ocultarse para no ser atacado la noche siguiente.</li>
          <li><b>Escuchá cómo vota cada uno:</b> quién abre votaciones, quién secunda rápido y quién evita votar en contra de ciertos jugadores suele ser la mejor pista.</li>
        </ul>
      </div>`,
    app:`
      <div class="gsec">
        <p class="eyebrow">Qué resuelve Auto-Werewolf</p>
        <h3>Un narrador automático para jugar sin que nadie quede afuera</h3>
        <p>En una partida tradicional alguien tiene que sacrificarse como narrador y no puede jugar. <b>Auto-Werewolf</b> automatiza todo: narra con voz (en español o inglés), reparte roles en secreto a cada celular, gestiona los turnos nocturnos, resuelve automáticamente todas las interacciones complejas (protecciones, guardaespaldas, venenos, enamorados, disparos del Cazador, conversiones y silenciamientos), reproduce música ambiental con transiciones suaves y guarda una crónica completa al final.</p>
      </div>

      <div class="gsec">
        <p class="eyebrow">Los 3 tipos de pantalla</p>
        <h3>Cómo organizar los dispositivos</h3>
        <div class="gcards">
          <div class="gmini">
            <span class="gtag aldea">1. La Mesa (Host)</span>
            <b>El dispositivo que dirige y narra</b>
            <p>Tocá <i>«Crear sala en este dispositivo»</i> en una computadora, tablet o celular (idealmente conectado a un parlante). Muestra el código de 4 letras, el QR y el botón para copiar el enlace de invitación. Configura reglas, mazos y roles, reproduce la voz y la música, y controla pausas, saltos de turno y paso a la noche.</p>
          </div>
          <div class="gmini">
            <span class="gtag lobos">2. Celular de cada jugador</span>
            <b>Tu carta secreta y tus decisiones</b>
            <p>Cada participante entra escaneando el QR, abriendo el enlace de invitación o ingresando el código de 4 letras. Desde su celular mira su rol, actúa de noche, abre/secunda/vota de día, consulta sus avisos secretos y elige su propio idioma o trato (<i>jugador / jugadora</i>).</p>
          </div>
          <div class="gmini">
            <span class="gtag solo">3. Proyector (Opcional)</span>
            <b>Vista pública para TV o pantalla grande</b>
            <p>Desde el lobby de la mesa podés abrir la <i>«Vista para el proyector»</i> (enlace <code>?ver=ABCD</code>). Muestra código QR, jugadores, temporizador, votaciones, cortinillas sincronizadas de anochecer/amanecer y la revelación dramática de muertes, con controles de tamaño de texto (<b>A− / A+</b>) y pantalla completa, sin mostrar jamás controles ni roles secretos.</p>
          </div>
        </div>
      </div>

      <div class="gsec">
        <p class="eyebrow">Antes de empezar (en la mesa)</p>
        <h3>Configuración de la sala</h3>
        <ul class="glist-b">
          <li><b>Reglas de la partida:</b> menú desplegable para activar/ajustar <i>Doctor no repite objetivo</i>, <i>Primera noche sin ataques</i>, <i>Revelar el rol de cada eliminado</i>, <i>Votación a la vista</i> (en vivo) o secreta, <i>Votaciones máximas por día</i>, tiempos límite por turno nocturno, para secundar, para votar y temporizador opcional de debate.</li>
          <li><b>Mazos guardados y compartibles:</b> incluye mazos listos (<i>Clásico</i>, <i>Intermedio</i>, <i>Avanzado</i>, <i>Caos</i>), permite guardar tus propios mazos, exportarlos/importarlos en JSON y compartir cualquier mazo con un enlace directo (<code>?mazo=...</code>).</li>
          <li><b>Roles e indicador de equilibrio:</b> elegí cuántos lobos comunes y qué roles especiales incluir (tocando <i>Ver reglas</i> en cualquiera). El medidor de equilibrio estima en tiempo real si el mazo favorece a los lobos, a la aldea o está parejo.</li>
          <li><b>Narrador y Sonido:</b> elegí idioma, subtítulos bilingües debajo de cada mensaje, voz del sistema (se recomiendan voces neurales como las de Microsoft Edge), velocidad de lectura y volúmenes independientes para música ambiental y efectos.</li>
        </ul>
      </div>

      <div class="gsec">
        <p class="eyebrow">Interactuar durante la partida</p>
        <h3>Cómo jugar cada turno desde tu celular</h3>
        <div class="gtip">
          <b>El truco de la noche (acciones señuelo):</b> cuando el narrador llama a un rol por la noche, <b>todos los celulares muestran la lista de jugadores</b>. Si es tu turno real, elegís tu objetivo (si sos lobo, ves los votos de tu manada en vivo). Si <b>no</b> es tu turno, tu pantalla te pide tocar de quién sospechás. Así todos tocan la pantalla y nadie puede descubrir roles por el sonido ni por quién mueve el celular.
        </div>
        <ul class="glist-b">
          <li><b>Ver tu carta en secreto:</b> tu carta aparece boca abajo; tocala para girarla y se ocultará sola a los 8 segundos. Cuando tenés una novedad privada sin leer durante el día (enamoramiento, conversión, silenciado, ataque resistido, etc.), el dorso brilla con el aviso <i>«Novedad en tu carta»</i>.</li>
          <li><b>Avisos al amanecer:</b> los vínculos creados de noche (como Cupido) y las conversiones se muestran recién al amanecer para que nunca tengas que abrir los ojos durante la noche.</li>
          <li><b>Votaciones de día:</b> tocá <i>«Abrir votación»</i> y elegí a un sospechoso. Otro jugador debe tocar <i>«Secundar votación»</i> para que se abra la urna (si nadie la secunda antes del tiempo límite, se cancela sola). Luego todos votan <i>A favor</i> o <i>En contra</i>.</li>
          <li><b>Habilidades de día:</b> roles como el Cura activan su poder desde adentro de su propia carta durante el día.</li>
          <li><b>Pasar a la noche y ayudas:</b> cada jugador puede marcar discretamente <i>«Quiero pasar a la noche»</i> (la mesa ve cuántos están listos), revisar el <i>Historial de la partida</i>, ver los <i>Roles en juego</i> o abrir la guía rápida de <i>Frases para el debate</i>.</li>
          <li><b>Controles de la mesa en vivo:</b> la mesa puede <b>Pausar / Reanudar</b> en cualquier fase, <b>Saltar turno</b> si alguien se traba, <b>Cerrar votación</b> con los votos actuales o <b>retirar a un jugador desconectado por abandono</b> tocando la <code>×</code> junto a su nombre.</li>
        </ul>
      </div>

      <div class="gsec">
        <p class="eyebrow">Detalles útiles</p>
        <h3>Funciones extra de comodidad</h3>
        <ul class="glist-b">
          <li><b>Pantalla siempre encendida:</b> el ícono de lámpara en la barra superior mantiene la pantalla activa para que no se bloquee en medio de la noche o el debate (podés desactivarlo con un toque).</li>
          <li><b>Avatares y vibración:</b> cada jugador tiene un color de avatar único y consistente en todos los dispositivos (sin relación con su rol). En celulares compatibles podés activar vibración suave al amanecer y al abrirse una votación.</li>
          <li><b>Reconexión y PWA:</b> si cerrás o recargás el navegador por error, volvés a entrar automáticamente a tu partida desde el mismo navegador. También podés instalar Auto-Werewolf como app en tu celular y recibirás un aviso cuando haya una versión nueva.</li>
          <li><b>Resumen final:</b> al terminar la partida se revelan todos los roles, la crónica completa turno por turno y un botón para descargar el resumen.</li>
        </ul>
      </div>`,
    search:'Buscar rol por nombre o efecto…',
    all:'Todos',
    varGroup:'Solitarios y variables',
    empty:'No hay roles que coincidan con esa búsqueda.',
    how:'Cómo juega',
    cases:'Casos especiales',
    close:'Cerrar'
  },
  en:{
    title:'Guide & role glossary',
    sub:'Learn how Werewolf works, how to run a game with Auto-Werewolf, and browse all 31 roles.',
    tabs:[
      {id:'game',ic:'moon',label:'What is Werewolf?'},
      {id:'app',ic:'sliders',label:'How to use the app'},
      {id:'roles',ic:'cards',label:'Role glossary'}
    ],
    game:`
      <div class="gsec">
        <p class="eyebrow">The game</p>
        <h3>What is Werewolf?</h3>
        <p><b>Werewolf</b> (also known as <i>Mafia</i>) is a <b>social deduction party game</b> for 5 or more players. At the start of each game, everyone secretly receives a role on a team. Nobody knows who anyone else is—except the werewolves, who know each other.</p>
        <p>The game alternates between <b>Nights</b> (everyone closes their eyes while special roles act silently) and <b>Days</b> (the village wakes up, learns what happened, and debates face-to-face to vote out a suspect).</p>
      </div>

      <div class="gsec">
        <p class="eyebrow">Teams & goals</p>
        <h3>How do you win?</h3>
        <div class="gcards">
          <div class="gmini">
            <span class="gtag aldea">Village</span>
            <b>Uncover the hidden threats</b>
            <p>Wins when no pack werewolves and no dangerous loners remain alive. Most villagers have no powers, but investigators, protectors, and special allies help expose lies.</p>
          </div>
          <div class="gmini">
            <span class="gtag lobos">Werewolves</span>
            <b>Hunt without getting caught</b>
            <p>Each night they secretly pick a victim; by day they blend in. They win when their team (including allies like Minion or Silencer) makes up at least half of living players and no loner is alive.</p>
          </div>
          <div class="gmini">
            <span class="gtag solo">Loners & Neutrals</span>
            <b>Play your own game</b>
            <p><b>Loners</b> (Serial Killer, Arsonist, Pied Piper) block everyone else from winning while alive and chase their own win condition. <b>Neutrals</b> (Tanner, Executioner) win immediately if they achieve their unique goal.</p>
          </div>
          <div class="gmini">
            <span class="gtag love">Lovers</span>
            <b>Survive together</b>
            <p>If Cupid links two players from <b>different teams</b>, they form their own duo: if one dies, the other dies of a broken heart; if they are the last two alive, the lovers win.</p>
          </div>
        </div>
      </div>

      <div class="gsec">
        <p class="eyebrow">Game flow</p>
        <h3>The Night & Day cycle</h3>
        <ol class="gsteps">
          <li><b>Secret deal:</b> each player checks their role privately on their phone.</li>
          <li><b>Night:</b> everyone closes their eyes. The narrator calls active roles in order (first-night setup roles like Doppelganger, Wolf Dog, Wild Child, or Cupid; then blocks, pack attacks, protections, investigations, and loners).</li>
          <li><b>Dawn:</b> everyone opens their eyes. Night casualties (and their cause of death) are revealed, and players check their card for any private notices.</li>
          <li><b>Day (Debate & Voting):</b> everyone talks, accuses, defends, and compares clues. Any living player can call a vote against a suspect; if another player seconds it, everyone votes <i>For</i> or <i>Against</i>. Eliminating someone requires an <b>absolute majority</b> of living votes.</li>
          <li><b>Back to sleep:</b> once debate or voting finishes, the village moves to the next night until one side meets its win condition.</li>
        </ol>
      </div>

      <div class="gsec">
        <p class="eyebrow">Golden rules</p>
        <h3>Tips for new players</h3>
        <ul class="glist-b">
          <li><b>Keep your card secret:</b> you can claim any role out loud (true or false), but never show your screen to prove it.</li>
          <li><b>Eliminated players stay silent:</b> once you are out, watch quietly without gestures, glances, or hints.</li>
          <li><b>Bluffing is part of the game:</b> werewolves must invent alibis, and key village roles often stay hidden so they are not targeted at night.</li>
          <li><b>Watch voting patterns:</b> who calls votes, who seconds quickly, and who refuses to vote against someone is often your strongest clue.</li>
        </ul>
      </div>`,
    app:`
      <div class="gsec">
        <p class="eyebrow">What Auto-Werewolf brings</p>
        <h3>An automatic narrator so everyone can play</h3>
        <p>In a traditional game, one person has to sit out and moderate. <b>Auto-Werewolf</b> handles everything automatically: voice narration (Spanish or English), private role dealing to every phone, night turn coordination, complex chain resolution (protections, bodyguards, poisons, lovers, Hunter shots, conversions, and silences), ambient music with smooth crossfades, and a downloadable end-of-game chronicle.</p>
      </div>

      <div class="gsec">
        <p class="eyebrow">The 3 screen types</p>
        <h3>Setting up your devices</h3>
        <div class="gcards">
          <div class="gmini">
            <span class="gtag aldea">1. The Host (Table)</span>
            <b>Runs and narrates the room</b>
            <p>Tap <i>“Create a room on this device”</i> on a laptop, tablet, or phone (ideally connected to a speaker). Displays the 4-letter code, QR code, and invite-link copy button. Configures rules, decks, and roles, plays voice and sound, and controls pauses, turn skips, and nightfall.</p>
          </div>
          <div class="gmini">
            <span class="gtag lobos">2. Player Phones</span>
            <b>Secret card & live actions</b>
            <p>Each player scans the QR, opens the invite link, or enters the 4-letter code. On their phone they view their card, act at night, call/second/cast votes by day, read private notices, and pick their own language and pronouns.</p>
          </div>
          <div class="gmini">
            <span class="gtag solo">3. Projector (Optional)</span>
            <b>Public view for a TV or big screen</b>
            <p>Open <i>“Projector view”</i> (<code>?ver=ABCD</code>) from the host lobby. Shows the QR code, players, timers, votes, synced nightfall/dawn curtains, and the dramatic death reveal—with <b>A− / A+</b> text scaling and fullscreen, without ever exposing controls or secret roles.</p>
          </div>
        </div>
      </div>

      <div class="gsec">
        <p class="eyebrow">Before starting (on the Host)</p>
        <h3>Room configuration</h3>
        <ul class="glist-b">
          <li><b>Game rules:</b> collapsible panel to configure <i>Doctor can't repeat a target</i>, <i>No attacks on Night 1</i>, <i>Reveal eliminated roles</i>, <i>Open voting</i> vs. secret voting, <i>Max votes per day</i>, night/seconding/voting timers, and an optional debate timer.</li>
          <li><b>Saved & shareable decks:</b> comes with presets (<i>Classic</i>, <i>Intermediate</i>, <i>Advanced</i>, <i>Chaos</i>), lets you save custom decks, export/import them as JSON, and share any deck via link (<code>?mazo=...</code>).</li>
          <li><b>Roles & balance meter:</b> pick regular werewolves and special roles (tap <i>See rules</i> on any card). The live balance bar estimates whether the deck favors the werewolves, the village, or is evenly matched.</li>
          <li><b>Narrator & Sound:</b> pick language, bilingual subtitles, system voice (neural voices like Microsoft Edge sound most natural), speaking speed, and separate volume sliders for ambient music and sound effects.</li>
        </ul>
      </div>

      <div class="gsec">
        <p class="eyebrow">Playing each phase</p>
        <h3>How to interact on your phone</h3>
        <div class="gtip">
          <b>The night decoy mechanic:</b> whenever the narrator calls a role at night, <b>every player's phone shows the player list</b>. If it is your real turn, you pick your target (werewolves see their packmates' votes live). If it is <b>not</b> your turn, your phone asks you to tap someone you suspect. That way everyone taps their screen and nobody can tell roles apart by sound or movement.
        </div>
        <ul class="glist-b">
          <li><b>Secret flip card:</b> your card sits face-down; tap to flip it and it hides itself after 8 seconds. Whenever you have an unread private notice during the day (love link, conversion, silenced, resisted attack, etc.), the card back glows with a badge.</li>
          <li><b>Dawn notices:</b> night-created links (like Cupid) and conversions appear at dawn so nobody ever has to open their eyes during the night.</li>
          <li><b>Day voting:</b> tap <i>“Call a vote”</i> and choose a suspect. Another player must tap <i>“Second the vote”</i> to open the ballot (otherwise it expires automatically). Then everyone votes <i>For</i> or <i>Against</i>.</li>
          <li><b>Day abilities:</b> roles like the Priest trigger their power from inside their own card during the day.</li>
          <li><b>Ready to sleep & tools:</b> players can discreetly tap <i>“I want to move to night”</i> (the host sees how many are ready), check the <i>Game history</i>, view <i>Roles in play</i>, or open the <i>Debate phrases</i> helper.</li>
          <li><b>Live host controls:</b> the host can <b>Pause / Resume</b> anytime, <b>Skip turn</b> if someone stalls, <b>Close vote</b> with current ballots, or <b>remove an abandoned offline player</b> via the <code>×</code> next to their name.</li>
        </ul>
      </div>

      <div class="gsec">
        <p class="eyebrow">Quality-of-life extras</p>
        <h3>Helpful built-in features</h3>
        <ul class="glist-b">
          <li><b>Keep screen awake:</b> the bulb button in the top bar prevents the screen from sleeping during long nights or debates (tap to toggle).</li>
          <li><b>Avatars & vibration:</b> every player gets a consistent unique color avatar across all devices (unrelated to their role). On supported phones you can toggle gentle vibration at dawn and when votes open.</li>
          <li><b>Reconnection & PWA:</b> accidentally refreshing drops you right back into your active game in the same browser. You can also install Auto-Werewolf as an app and get notified whenever a new update is ready.</li>
          <li><b>End-of-game summary:</b> reveals every player's role, the full turn-by-turn chronicle, and a button to download the summary.</li>
        </ul>
      </div>`,
    search:'Search role by name or ability…',
    all:'All',
    varGroup:'Loners & variable',
    empty:'No roles match that search.',
    how:'How it plays',
    cases:'Special cases',
    close:'Close'
  }
};

const groupOf=k=>{
  const r=R[k];
  if(r.team==='lobos')return 'lobos';
  if(r.team==='solo'||r.team==='neutral'||r.lobbyGroup==='variable')return 'solo';
  return 'aldea';
};

export function guideSheet(startTab='game'){
  const el=document.getElementById('sheet');if(!el)return;
  const G0=GUIDE[LANG==='en'?'en':'es'];
  const allKeys=Object.keys(R);
  let tab=startTab,flt='all',q='';

  const counts={
    all:allKeys.length,
    aldea:allKeys.filter(k=>groupOf(k)==='aldea').length,
    lobos:allKeys.filter(k=>groupOf(k)==='lobos').length,
    solo:allKeys.filter(k=>groupOf(k)==='solo').length
  };

  const renderGlossary=()=>{
    const ql=q.trim().toLowerCase();
    const list=allKeys.filter(k=>{
      if(flt!=='all'&&groupOf(k)!==flt)return false;
      if(!ql)return true;
      const r=RT(k);
      return `${r.n} ${r.desc} ${r.how||''}`.toLowerCase().includes(ql);
    });
    const listEl=document.getElementById('gRlist');
    if(!listEl)return;
    listEl.innerHTML=list.length?list.map(k=>{
      const r=RT(k);
      return `<details class="grc"><summary>${emb(k)}<div class="grb"><div class="grh"><b>${esc(r.n)}</b><span class="gtag ${r.team}">${esc(teamName(r.team))}</span></div><p>${esc(r.desc)}</p></div></summary>
        <div class="grx"><h4>${esc(G0.how)}</h4><p>${esc(r.how||r.desc)}</p>${r.cases&&r.cases.length?`<h4>${esc(G0.cases)}</h4><ul>${r.cases.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`:''}</div></details>`;
    }).join(''):`<p class="sub c" style="margin:24px 0">${esc(G0.empty)}</p>`;
  };

  const renderBody=()=>{
    const body=document.getElementById('gBody');if(!body)return;
    body.scrollTop=0;
    if(tab==='game'){body.innerHTML=G0.game;return}
    if(tab==='app'){body.innerHTML=G0.app;return}
    const filters=[
      ['all',G0.all],
      ['aldea',T('Aldea')],
      ['lobos',T('Lobos')],
      ['solo',G0.varGroup]
    ];
    body.innerHTML=`<div class="gfilt">
      <input id="gQ" type="search" value="${esc(q)}" placeholder="${esc(G0.search)}" autocomplete="off">
      <div class="gfbar">${filters.map(([id,lbl])=>`<button type="button" class="gfp${flt===id?' on':''}" data-gf="${id}">${esc(lbl)} <span>${counts[id]}</span></button>`).join('')}</div>
    </div><div class="glist" id="gRlist"></div>`;
    const qi=document.getElementById('gQ');
    if(qi)qi.oninput=ev=>{q=ev.target.value;renderGlossary()};
    body.querySelectorAll('[data-gf]').forEach(b=>b.onclick=()=>{
      flt=b.dataset.gf;
      body.querySelectorAll('[data-gf]').forEach(x=>x.classList.toggle('on',x.dataset.gf===flt));
      renderGlossary();
    });
    renderGlossary();
  };

  el.innerHTML=`<div class="pane gpane" role="dialog" aria-modal="true" aria-labelledby="gT">
    <div class="gtop">
      <div class="ghead">
        <span class="ai">${ic('book')}</span>
        <div class="ght"><h2 id="gT">${esc(G0.title)}</h2><p>${esc(G0.sub)}</p></div>
        <button type="button" class="gx" id="gX" aria-label="${esc(G0.close)}">${ic('x')}</button>
      </div>
      <div class="gtabs" role="tablist">
        ${G0.tabs.map(t=>`<button type="button" role="tab" class="gtab${tab===t.id?' on':''}" aria-selected="${tab===t.id}" data-gt="${t.id}">${ic(t.ic)}<span>${esc(t.label)}</span>${t.id==='roles'?`<b class="gcnt">${counts.all}</b>`:''}</button>`).join('')}
      </div>
    </div>
    <div class="gbody" id="gBody"></div>
  </div>`;
  el.hidden=false;

  const close=()=>{el.hidden=true;el.innerHTML='';document.removeEventListener('keydown',kd)};
  const kd=e=>{if(e.key==='Escape')close()};
  document.addEventListener('keydown',kd);
  el.onclick=e=>{if(e.target===el)close()};
  on('gX',close);
  el.querySelectorAll('[data-gt]').forEach(b=>b.onclick=()=>{
    tab=b.dataset.gt;
    el.querySelectorAll('[data-gt]').forEach(x=>{const a=x.dataset.gt===tab;x.classList.toggle('on',a);x.setAttribute('aria-selected',String(a))});
    renderBody();
  });
  renderBody();
  document.getElementById('gX').focus();
}
