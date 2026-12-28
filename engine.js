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
   n, desc              nombre y descripción corta (una línea) que ve el jugador.
   abbr                 monograma de una o dos letras que identifica al rol en pantalla.
   lobbyGroup           'variable': en el lobby se muestra en “Bando propio o variable” aunque empiece en la aldea.
   how, cases           reglas completas: cómo juega y sus casos especiales (se muestran en “Ver reglas”).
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
     effect              al amanecer: 'kill' | 'protect' | 'guard' | 'block' | 'swap' | 'silence' | 'charm'.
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
     killText(n,g)       para 'kill': cómo se anuncia la muerte.  g: trato elegido por el jugador (f = femenino; si no, masculino).
     ask                 instrucción en pantalla.
     targets(me,A,ctx)   a quiénes puede elegir. me = id propio, A = vivos, ctx = {mates,kin,last,noRepeat,dead}.
     chron(t)            línea de la crónica final (t = nombre o "A y B").
   day                  acción de día: {once, effect, label, ask, targets, chron}. */
export const R={
  cupido:{n:'Cupido',
    abbr:"Cp",how:"La primera noche elegís a dos jugadores (podés incluirte). Quedan enamorados, pero nadie se despierta: al cerrar tu turno el narrador avisa que revisen su carta durante el día. Al amanecer, la carta de cada amante muestra de quién está enamorado y qué rol tiene.",
    cases:["Si uno de los amantes muere, por la causa que sea, el otro muere de amor en ese mismo momento.", "Si enamorás a un aldeano y a un lobo, cada uno sigue jugando para su bando, pero además tienen una victoria propia: si quedan los dos solos con vida, ganan los amantes y pierden todos los demás.", "Los amantes que son del mismo bando también pueden ganar con su bando de la forma normal.", "Vos ganás con la aldea, aunque los amantes sean de otro bando (salvo que te hayas elegido a vos).", "Solo actuás la primera noche; después sos un aldeano más."],
   team:'aldea',w:-3,
    desc:'La primera noche unís a dos jugadores como amantes. Si uno muere, el otro también.',
    night:{order:1,first:true,pick:2,effect:'link',link:'love',call:'Cupido',ask:'Elegí a los dos enamorados.',
      lines:['Una flecha corta el aire de la noche.','El amor también despierta de noche.'],
      targets:(me,A)=>A,chron:t=>`💘 Cupido unió a ${t} como amantes.`}},
  nino:{n:'Niño travieso',
    abbr:"NT",how:"Una sola vez en toda la partida, de noche, elegís a dos jugadores (no a vos) e intercambiás sus cartas. El cambio se aplica al amanecer y cada uno recibe un aviso privado con su rol nuevo.",
    cases:["Podés tocar “No hacer nada” y guardar el poder para otra noche.", "El intercambio ocurre antes que los ataques: si cambiás a la víctima de los lobos con otro, el ataque sigue cayendo sobre la misma persona, pero ya con su rol nuevo.", "Quien recibe una carta de lobo entra a la manada y ve a sus compañeros; quien la pierde, sale.", "Los poderes de un solo uso van con la carta: si intercambiás a un Cura que ya usó el agua bendita, el nuevo Cura tampoco puede usarla.", "No cambia los vínculos: los amantes siguen siendo amantes."],
   team:'aldea',w:-1,
    desc:'Una sola vez en la partida, de noche, podés intercambiar el rol de dos jugadores. Ellos reciben un aviso privado al amanecer.',
    night:{order:2,prio:5,pick:2,once:true,optional:true,effect:'swap',call:'Niño travieso',ask:'Elegí a dos jugadores para intercambiar sus roles.',
      lines:['Unos pasitos traviesos recorren el pueblo.','Alguien tiene ganas de hacer una travesura.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🎭 El Niño travieso eligió intercambiar a ${t}.`}},
  lobo:{n:'Lobo',
    abbr:"L",how:"Cada noche la manada se despierta y vota en sus celulares a quién atacar. Cada lobo ve en vivo lo que eligen sus compañeros y puede cambiar su voto.",
    cases:["Si todos coinciden, el ataque se decide al instante. Si no, tienen 25 segundos más; después gana la opción más votada y un empate se sortea.", "No pueden atacarse entre ellos.", "El ataque puede fallar: el Doctor o la Bruja pueden salvar a la víctima, el Guardaespaldas puede morir en su lugar, el Anciano resiste el primero y el Asesino en serie es inmune.", "Si atacan al Humano maldito, no muere: se convierte en lobo y caza con la manada desde la noche siguiente.", "Ganan cuando su bando (incluido el Esbirro) es al menos la mitad de los vivos y no queda con vida ningún Asesino en serie."],
   team:'lobos',w:-6,base:true,pack:true,
    desc:'Cada noche, junto a los demás lobos, elegís a quién devorar.',
    night:{order:3,prio:30,effect:'kill',call:'Lobos',plural:true,group:true,ask:'Pónganse de acuerdo y voten a quién devorar.',
      lines:['Los lobos huelen sangre esta noche.','Se escuchan aullidos a lo lejos.','Unos ojos amarillos brillan en la oscuridad.','Algo se mueve entre los árboles.'],
      killText:(n,g)=>`${n} fue devorad${g==='f'?'a':'o'} por los lobos.`,
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.mates||[]).includes(x.id)),chron:t=>`🐺 Los lobos eligieron atacar a ${t}.`}},
  doctor:{n:'Doctor',
    abbr:"Dr",how:"Cada noche elegís a un jugador (podés ser vos) para protegerlo.",
    cases:["Si esa noche lo atacan, sobrevive. Protege de cualquier ataque nocturno: lobos, Asesino en serie y veneno de la Bruja.", "Con la regla “El Doctor no repite objetivo” activada, no podés proteger a la misma persona dos noches seguidas.", "No protege de lo que pasa de día (votación, agua bendita, disparo del Cazador) ni de morir de amor."],
   team:'aldea',w:4,
    desc:'Cada noche protegés a un jugador del ataque de los lobos.',
    night:{order:4,prio:10,effect:'protect',call:'Doctor',ask:'Elegí a quién proteger.',
      lines:['El maletín se abre en silencio.','Alguien prepara vendas en la oscuridad.','Hay una vida que se puede salvar esta noche.'],
      targets:(me,A,c={})=>A.filter(x=>!(c.noRepeat&&c.last&&x.id===c.last)),chron:t=>`🩺 El Doctor protegió a ${t}.`}},
  vidente:{n:'Vidente',
    abbr:"V",how:"Cada noche elegís a un jugador (no a vos) y ves su rol exacto durante unos segundos.",
    cases:["Al Esbirro lo ves como Aldeano.", "Ves el rol que la persona tiene en ese momento: si esa misma noche el Niño travieso la intercambia, el cambio todavía no se aplicó.", "Si el Doble copió a alguien, lo ves con el rol copiado."],
   team:'aldea',w:7,
    desc:'Cada noche descubrís el rol exacto de un jugador.',
    night:{order:5,prio:40,effect:'inspect',reveal:'role',call:'Vidente',ask:'Elegí a quién investigar.',
      lines:['La bola de cristal empieza a brillar.','Las cartas del destino esperan.','Una luz tenue se enciende en la ventana de la vidente.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🔮 La Vidente investigó a ${t}.`}},
  cazador:{n:'Cazador',
    abbr:"Cz",how:"Cuando morís, por la causa que sea (lobos, votación, agua bendita, amor u otro ataque), elegís en tu celular a quién llevarte con vos.",
    cases:["Tenés un tiempo límite para elegir; si no elegís a tiempo, no disparás.", "Ninguna protección frena tu disparo.", "Si tu disparo mata a un amante, el otro muere de amor."],
   team:'aldea',w:3,onDeath:{action:'shoot'},
    desc:'Si morís, por la causa que sea, elegís a quién llevarte con vos.'},
  cura:{n:'Cura',
    abbr:"Cu",how:"Una sola vez en la partida, de día, arrojás agua bendita sobre alguien desde tu carta.",
    cases:["Si es de la manada (Lobo o Lobo vidente), muere esa persona.", "Si no lo es, morís vos. Eso incluye al Esbirro y al Asesino en serie: juegan en contra de la aldea, pero no son lobos.", "Se resuelve en el momento, aunque haya una votación en curso."],
   team:'aldea',w:3,
    desc:'Una sola vez, de día, podés arrojar agua bendita sobre alguien: si es lobo muere; si no, morís vos.',
    day:{once:true,effect:'holy',label:'Arrojar agua bendita (una sola vez)',ask:'¿Sobre quién? Si no es lobo, morirás vos.',
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`✝️ El Cura arrojó agua bendita sobre ${t}.`}},
  humano:{n:'Humano maldito',
    abbr:"HM",how:"Empezás en la aldea y no tenés poderes.",
    cases:["Si los lobos te atacan de noche, no morís: te convertís en Lobo en secreto, recibís un aviso con tus compañeros y cazás con la manada desde la noche siguiente.", "Si esa noche te protegen (Doctor, Bruja), el ataque no te alcanza y seguís siendo humano.", "Los demás ataques (Asesino en serie, veneno de la Bruja) te matan como a cualquiera.", "Mientras no te conviertan, la Vidente te ve como Humano maldito."],
   team:'aldea',w:-3,onAttacked:{convert:'lobo',by:['lobo']},
    desc:'Sos de la aldea. Si los lobos te atacan no morís: te convertís en lobo en secreto y actuás con ellos desde la noche siguiente.'},
  /* ----- Aldea ----- */
  alcalde:{n:'Alcalde',
    abbr:"Al",how:"Tu voto en las votaciones de día vale doble.",
    cases:["Tu rol es secreto, pero los números de la votación pueden delatarte (por ejemplo, “a favor: 3” con dos votantes).", "Para eliminar a alguien hace falta más de la mitad del total de votos de los vivos, contando tu voto doble."],
   team:'aldea',w:2,vote:{weight:2},
    desc:'Tu voto de día vale doble.'},
  tonto:{n:'Tonto del pueblo',
    abbr:"TP",how:"La primera vez que el pueblo te elimina por votación, no morís.",
    cases:["Quedás revelado: todos ven tu rol junto a tu nombre.", "Perdés el voto por el resto de la partida, aunque podés seguir abriendo y secundando votaciones.", "Si te vuelven a eliminar por votación, morís.", "De noche morís como cualquiera."],
   team:'aldea',w:2,
    onLynch:{survive:true,reveal:true,noVote:true,text:n=>`En el último momento el pueblo se apiada de ${n}: sobrevive, pero ya no puede votar.`},
    desc:'La primera vez que te eliminen por votación sobrevivís: quedás revelado y perdés el voto.'},
  anciano:{n:'Anciano',
    abbr:"An",how:"Resistís el primer ataque nocturno; el segundo te mata.",
    cases:["Cuentan los ataques de cualquier asesino nocturno: lobos, Asesino en serie y veneno de la Bruja.", "Si esa noche te protegen, el ataque no cuenta.", "Cuando resistís un ataque, recibís un aviso privado.", "Por votación o de día morís como cualquiera."],
   team:'aldea',w:3,lives:2,
    desc:'Resistís el primer ataque de los lobos. El segundo te mata.'},
  guardaespaldas:{n:'Guardaespaldas',
    abbr:"G",how:"Cada noche elegís a otro jugador para cuidarlo (no podés cuidarte a vos).",
    cases:["Si esa noche atacan a quien cuidás, morís vos en su lugar y esa persona sobrevive.", "Si el Doctor te protege esa misma noche, no muere nadie.", "Podés cuidar a la misma persona varias noches seguidas.", "No protegés de lo que pasa de día ni de morir de amor."],
   team:'aldea',w:3,
    desc:'Cada noche elegís a alguien para cuidar. Si los lobos lo atacan, morís vos en su lugar.',
    night:{order:4.2,prio:10,effect:'guard',call:'Guardaespaldas',ask:'Elegí a quién cuidar esta noche.',
      lines:['Alguien monta guardia en la oscuridad.','Unos pasos firmes recorren el pueblo.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🛡️ El Guardaespaldas cuidó a ${t}.`}},
  aprendiz:{n:'Vidente aprendiz',
    abbr:"VA",how:"Cada noche investigás a alguien y descubrís solo su bando: “es de la aldea”, “es de los lobos” o “juega por su cuenta”.",
    cases:["Al Esbirro lo ves como de la aldea.", "El Asesino en serie y el Curtidor aparecen como “juega por su cuenta”."],
   team:'aldea',w:4,
    desc:'Cada noche descubrís el bando de un jugador, pero no su rol exacto.',
    night:{order:5.2,prio:40,effect:'inspect',reveal:'team',call:'Vidente aprendiz',ask:'Elegí a quién investigar.',
      lines:['Una aprendiz hojea su libro de presagios.','Una vela tiembla en la ventana de la aprendiz.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🔭 La Vidente aprendiz investigó a ${t}.`}},
  bruja:{n:'Bruja',
    abbr:"B",how:"Te despertás después de los lobos y ves a quién atacaron. Tenés dos pociones, y cada una se usa una sola vez en la partida.",
    cases:["Poción de vida: protege a la víctima de los lobos de cualquier ataque esa noche.", "Poción de muerte: mata al jugador que elijas (no a vos).", "Solo podés usar una poción por noche.", "Tu veneno lo frenan el Doctor y el Guardaespaldas como cualquier ataque, y al Anciano le cuenta como un ataque.", "Cuando ya gastaste las dos pociones, el narrador te sigue llamando igual, para no delatar nada."],
   team:'aldea',w:4,
    desc:'Tenés dos pociones de un solo uso: la de vida salva a la víctima de los lobos (que ves esa noche) y la de muerte mata a quien elijas. Una poción por noche.',
    night:{order:3.6,prio:35,effect:'witch',charges:['heal','kill'],call:'Bruja',ask:'Elegí una poción o no uses ninguna.',
      lines:['Un caldero burbujea en la casa del bosque.','Huele a hierbas y a secretos.'],
      killText:(n,g)=>`${n} murió envenenad${g==='f'?'a':'o'}.`,
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🧪 La Bruja actuó sobre ${t}.`}},
  medium:{n:'Médium',
    abbr:"M",how:"Cada noche elegís a un jugador muerto y descubrís qué rol tenía al morir.",
    cases:["Si todavía no murió nadie, tocás “Continuar”.", "Con la regla “Revelar el rol de cada muerto” activada, tu poder pierde valor: conviene no combinarlos."],
   team:'aldea',w:2,
    desc:'Cada noche hablás con un muerto y descubrís qué rol tenía.',
    night:{order:5.6,prio:40,effect:'inspect',reveal:'role',call:'Médium',ask:'Elegí a qué muerto consultar.',
      lines:['Las velas parpadean: los muertos quieren hablar.','Un susurro llega desde el cementerio.'],
      targets:(me,A,c={})=>c.dead||[],chron:t=>`🕯️ El Médium consultó a ${t}.`}},
  detective:{n:'Detective',
    abbr:"Dt",how:"Cada noche elegís a dos jugadores (no a vos) y descubrís si son del mismo bando.",
    cases:["No sabés de qué bando son, solo si coinciden.", "Al Esbirro lo considerás de la aldea.", "El Asesino en serie y el Curtidor no comparten bando con nadie."],
   team:'aldea',w:4,
    desc:'Cada noche elegís a dos jugadores y descubrís si son del mismo bando.',
    night:{order:5.4,prio:40,pick:2,effect:'compare',call:'Detective',ask:'Elegí a dos jugadores para comparar.',
      lines:['Alguien repasa sus notas a la luz de un farol.','Una lupa brilla en la oscuridad.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🕵️ El Detective comparó a ${t}.`}},
  mason:{n:'Masón',
    abbr:"Ms",how:"No tenés poderes nocturnos, pero desde el inicio ves en tu carta quiénes más son Masones.",
    cases:["Pueden jugar hasta 3 Masones en la misma partida. Conviene poner al menos 2; si jugás solo, sos un aldeano más.", "Sabés con certeza que tus compañeros Masones empezaron en la aldea.", "Si el Niño travieso intercambia a un Masón, quien recibe la carta pasa a ver a los demás Masones y quien la pierde deja de verlos."],
   team:'aldea',w:2,max:3,know:true,
    desc:'Sabés desde el inicio quiénes más tienen tu mismo rol. Pueden jugar hasta 3.'},
  tabernero:{n:'Tabernero',
    abbr:"Tb",how:"Cada noche elegís a otro jugador para distraerlo en la taberna y anular su acción nocturna.",
    cases:["Si bloqueás a un rol que investiga (Vidente, Aprendiz, Detective, Médium o Lobo vidente), esa noche no ve nada.", "Si bloqueás a un asesino solitario o al último lobo con vida, su ataque se anula. Si hay varios lobos, el ataque solo se frena si todos los lobos que votaron fueron bloqueados.", "No podés elegir a la misma persona dos noches seguidas.", "Actuás después de los roles de primera noche (Doble, Perro lobo, Niño salvaje y Cupido), así que no los bloqueás."],
   team:'aldea',w:3,
    desc:'Cada noche elegís a alguien y anulás su acción nocturna. No podés repetir objetivo.',
    night:{order:1.5,prio:1,effect:'block',call:'Tabernero',ask:'Elegí a quién distraer esta noche.',
      lines:['Las luces de la taberna siguen encendidas.','Alguien invita una ronda a medianoche.'],
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.last&&x.id===c.last)),chron:t=>`🍺 El Tabernero bloqueó a ${t}.`}},
  /* ----- Lobos ----- */
  esbirro:{n:'Esbirro',
    abbr:"E",how:"Jugás para los lobos: desde el principio ves en tu carta quiénes son, y ganás si ganan ellos.",
    cases:["No sos lobo: no te despertás con la manada, no atacás y los lobos no saben quién sos.", "Las investigaciones te ven como Aldeano y como de la aldea.", "El agua bendita no te mata: si la arrojan sobre vos, muere el Cura.", "Contás para la mayoría de los lobos, pero si mueren todos los lobos, la aldea gana aunque sigas con vida."],
   team:'lobos',w:-6,seesPack:true,appears:{role:'aldeano',team:'aldea'},
    desc:'Sabés quiénes son los lobos y ganás con ellos, pero no sos lobo: no atacás de noche y las investigaciones te ven como aldeano.'},
  lobo_vidente:{n:'Lobo vidente',
    abbr:"LV",how:"Sos un lobo más: atacás con la manada. Además, cada noche tenés un turno propio para descubrir el rol exacto de alguien.",
    cases:["No podés investigar a tus compañeros de manada.", "La Vidente te ve como Lobo vidente.", "El agua bendita te mata, como a cualquier lobo."],
   team:'lobos',w:-9,pack:true,joins:['lobo'],
    desc:'Atacás con la manada y, además, cada noche descubrís el rol de un jugador.',
    night:{order:3.3,prio:40,effect:'inspect',reveal:'role',call:'Lobo vidente',ask:'Elegí a quién investigar.',
      lines:['Unos ojos de lobo ven más allá de la oscuridad.'],
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.mates||[]).includes(x.id)),chron:t=>`👁️ El Lobo vidente investigó a ${t}.`}},
  silenciador:{n:'Silenciador',
    abbr:"Si",how:"Jugás para los lobos y sabés quiénes son. Cada noche elegís a un jugador para dejarlo sin voto durante el día siguiente.",
    cases:["La persona silenciada recibe un aviso privado al amanecer y no puede votar en las votaciones de ese día (al anochecer recupera su voto).", "No podés silenciar a la misma persona dos noches seguidas.", "No sos parte de la manada: no atacás con los lobos, el agua bendita no te mata y si mueren todos los lobos la aldea gana igual."],
   team:'lobos',w:-4,seesPack:true,
    desc:'Jugás para los lobos y cada noche dejás sin voto a un jugador durante el día siguiente.',
    night:{order:4.5,prio:15,effect:'silence',call:'Silenciador',ask:'Elegí a quién dejar sin voto mañana.',
      lines:['Un dedo se apoya sobre los labios en la oscuridad.','Alguien perderá su voz al amanecer.'],
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.last&&x.id===c.last)),chron:t=>`🤫 El Silenciador dejó sin voto a ${t}.`}},
  lobo_cachorro:{n:'Lobo cachorro',
    abbr:"LC",how:"Sos un lobo más: atacás con la manada cada noche. Si morís, la noche siguiente los lobos atacan a dos víctimas.",
    cases:["Tu muerte enfurece a la manada por cualquier causa (votación, agua bendita, disparo, amor o ataque nocturno).", "La noche siguiente a tu muerte, los lobos eligen a dos jugadores distintos (si solo queda un objetivo posible, eligen uno).", "El agua bendita te mata y la Vidente te ve como Lobo cachorro."],
   team:'lobos',w:-8,pack:true,joins:['lobo'],onDeath:{action:'frenzy'},
    desc:'Atacás con la manada. Si morís, la noche siguiente los lobos devoran a dos víctimas.'},
  lobo_alfa:{n:'Lobo alfa',
    abbr:"LA",how:"Sos un lobo más: atacás con la manada cada noche. Además, una sola vez en la partida podés infectar a la víctima de los lobos: en vez de morir, se convierte en Lobo en secreto.",
    cases:["Te despertás justo después de la manada y decidís si infectar a su víctima de esa noche o guardar el poder.", "Si el Doctor protege a la víctima o el Guardaespaldas la cuida, la infección falla. Tampoco afecta al Asesino en serie.", "Quien se convierte recibe un aviso privado al amanecer y caza con la manada desde la noche siguiente.", "El agua bendita te mata y la Vidente te ve como Lobo alfa."],
   team:'lobos',w:-9,pack:true,joins:['lobo'],
    desc:'Atacás con la manada y, una vez por partida, podés convertir a la víctima de los lobos en un lobo más.',
    night:{order:3.1,prio:29,once:true,optional:true,effect:'bite',call:'Lobo alfa',ask:'Podés infectar a la víctima de la manada esta noche.',
      lines:['Un gruñido grave resuena entre los árboles.','El líder de la manada acecha en silencio.'],
      targets:()=>[],chron:t=>`🩸 El Lobo alfa infectó a ${t}.`}},
  /* ----- Solitarios y bandos propios ----- */
  asesino:{n:'Asesino en serie',
    abbr:"AS",how:"Jugás solo. Cada noche elegís a una víctima.",
    cases:["Los lobos no pueden matarte: su ataque no te hace nada.", "El Doctor, la Bruja y el Guardaespaldas pueden frenar tu ataque.", "Podés morir por votación, por el veneno de la Bruja o por el disparo del Cazador. El agua bendita no te afecta: muere el Cura.", "Mientras sigas con vida, no gana ni la aldea ni los lobos.", "Ganás si quedás con vida junto a un solo jugador más (o solo)."],
   team:'solo',w:-8,immuneTo:['lobo'],
    desc:'Jugás solo. Cada noche matás a alguien y ganás si quedás último (o con un solo rival). Los lobos no pueden matarte.',
    win:{prio:20,text:'El asesino en serie ha ganado.',check:(A,all,me)=>me.alive&&A.length<=2},
    night:{order:6,prio:32,effect:'kill',call:'Asesino en serie',ask:'Elegí a tu víctima.',
      lines:['Un cuchillo brilla bajo la luna.','Alguien camina solo por el pueblo, y no está de paseo.'],
      killText:(n,g)=>`${n} fue asesinad${g==='f'?'a':'o'}.`,
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🔪 El Asesino en serie eligió a ${t}.`}},
  piromano:{n:'Pirómano',
    abbr:"Pr",how:"Jugás solo. Cada noche podés rociar con gasolina a un jugador o prender fuego para eliminar a la vez a todos los jugadores rociados.",
    cases:["Quien es rociado no recibe ningún aviso.", "Podés prender fuego cualquier noche en la que haya al menos un jugador vivo rociado.", "El Doctor, el Guardaespaldas y el Anciano pueden frenar el fuego como cualquier ataque nocturno.", "Mientras sigas con vida, no gana ni la aldea ni los lobos. Ganás si quedás último (o con un solo rival)."],
   team:'solo',w:-8,
    desc:'Jugás solo. Cada noche rociás con gasolina a alguien o prendés fuego a todos los rociados a la vez.',
    win:{prio:20,text:'El pirómano ha ganado.',check:(A,all,me)=>me.alive&&A.length<=2},
    night:{order:6.2,prio:33,effect:'pyro',call:'Pirómano',ask:'Elegí a quién rociar con gasolina, o prendé fuego a todos los rociados.',
      lines:['Huele a gasolina en la oscuridad.','Una chispa se enciende y se apaga entre las casas.'],
      killText:n=>`${n} murió en el incendio del Pirómano.`,
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.doused||[]).includes(x.id)),chron:t=>`🔥 El Pirómano actuó sobre ${t}.`}},
  flautista:{n:'Flautista',
    abbr:"Fl",how:"Jugás solo. Cada noche encantás hasta a dos jugadores vivos con tu música. Ganás cuando todos los demás jugadores vivos estén encantados.",
    cases:["Si solo queda un jugador vivo sin encantar, elegís a ese solo.", "Quien queda encantado recibe un aviso privado al amanecer, pero no sabe quién es el Flautista.", "No sos inmune a los lobos ni a otros ataques, y mientras sigas con vida no gana ni la aldea ni los lobos.", "Si el Tabernero te bloquea esa noche, no encantás a nadie."],
   team:'solo',w:-7,
    desc:'Jugás solo. Cada noche encantás a dos jugadores y ganás cuando todos los demás vivos estén encantados.',
    win:{prio:15,text:'El flautista ha ganado: todo el pueblo baila al son de su flauta.',check:(A,all,me)=>me.alive&&A.every(p=>p.id===me.id||!!p.charmed)},
    night:{order:5.8,prio:20,pick:2,effect:'charm',call:'Flautista',ask:'Elegí a dos jugadores para encantar.',
      lines:['Una melodía hipnótica flota entre las casas.','El sonido de una flauta recorre la noche.'],
      targets:(me,A,c={})=>A.filter(x=>x.id!==me&&!(c.charmed||[]).includes(x.id)),chron:t=>`🪈 El Flautista encantó a ${t}.`}},
  curtidor:{n:'Curtidor',
    abbr:"Ct",how:"Jugás tu propia partida: ganás solo si el pueblo te elimina por votación.",
    cases:["Si eso pasa, la partida termina en ese momento y pierden todos los demás.", "Si morís de otra forma (de noche, por el disparo del Cazador, de amor), no ganás.", "Mientras sigas con vida, no impedís que ganen la aldea o los lobos.", "Las investigaciones te muestran como “juega por su cuenta”."],
   team:'neutral',w:-2,
    desc:'Estás harto de la vida en el pueblo: ganás solo si te eliminan por votación. Si pasa, la partida termina y pierden todos los demás.',
    win:{prio:5,text:'El curtidor ha ganado: consiguió que el pueblo votara en su contra.',check:(A,all,me)=>!!me.lynched}},
  verdugo:{n:'Verdugo',
    abbr:"Vd",how:"Al empezar la partida recibís un objetivo secreto en tu carta. Ganás al instante si conseguís que el pueblo elimine a tu objetivo por votación.",
    cases:["Tu objetivo no sabe que lo estás persiguiendo.", "Si tu objetivo muere de cualquier otra forma (de noche, por disparo, agua bendita o amor), te convertís en Curtidor: pasarás a ganar solo si el pueblo te elimina a vos por votación.", "Mientras sigas con vida, no impedís que ganen la aldea o los lobos.", "Las investigaciones te muestran como “juega por su cuenta”."],
   team:'neutral',w:-2,
    desc:'Recibís un objetivo secreto al empezar: ganás al instante si el pueblo lo elimina por votación.',
    win:{prio:6,text:'El verdugo ha ganado: logró que el pueblo eliminara a su objetivo.',
      check:(A,all,me)=>{if(!me.alive)return false;const tid=linkOf(me,'target'),tp=all.find(x=>x.id===tid);return !!tp&&!!tp.lynched}}},
  perro:{n:'Perro lobo',lobbyGroup:'variable',
    abbr:"PL",how:"La primera noche, antes que nadie, elegís de qué lado jugar.",
    cases:["Quedarte con la aldea: pasás a ser un Aldeano.", "Unirte a los lobos: pasás a ser un Lobo y cazás con la manada esa misma noche.", "Si no elegís a tiempo, seguís en la aldea, sin poderes.", "Nadie más se entera de lo que elegiste."],
   team:'aldea',w:-2,
    desc:'La primera noche elegís de qué lado jugar: seguís siendo un aldeano o te unís a los lobos como un Lobo más.',
    night:{order:0.5,first:true,effect:'choose',call:'Perro lobo',ask:'Elegí de qué lado vas a jugar.',
      options:[{id:'aldea',label:'Quedarme con la aldea',role:'aldeano'},{id:'lobos',label:'Unirme a los lobos',role:'lobo'}],
      lines:['Un perro aúlla, sin saber si es perro o lobo.'],
      targets:()=>[],chron:t=>`🐕 El Perro lobo eligió: ${t}.`}},
  doble:{n:'Doble',lobbyGroup:'variable',
    abbr:"Db",how:"La primera noche, antes que nadie, elegís a otro jugador y copiás su rol.",
    cases:["Desde ese momento sos exactamente ese rol, con su bando y sus poderes. La persona copiada no se entera.", "Si copiás a un lobo, entrás a la manada y atacás esa misma noche.", "Si copiás un rol de primera noche que todavía no actuó (como Cupido), también lo usás esa noche.", "Los poderes de un solo uso se comparten con el original: si uno de los dos usa el del Niño travieso o el del Cura, el otro ya no puede.", "Si no elegís a tiempo, seguís siendo Doble, sin poderes, y jugás con la aldea."],
   team:'aldea',w:0,
    desc:'La primera noche elegís a alguien y copiás su rol: desde ese momento sos eso, con su bando y sus poderes.',
    night:{order:0.4,first:true,effect:'copy',call:'Doble',ask:'Elegí a quién copiar.',
      lines:['Un espejo refleja una cara que no es la suya.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🪞 El Doble copió a ${t}.`}},
  nino_salvaje:{n:'Niño salvaje',lobbyGroup:'variable',
    abbr:"NS",how:"Empezás en la aldea. La primera noche elegís a otro jugador como tu modelo a seguir. Si esa persona muere, te convertís en Lobo.",
    cases:["Mientras tu modelo siga con vida, jugás para la aldea y no tenés poderes nocturnos.", "Si tu modelo muere (de noche, por votación, disparo o agua bendita), te convertís en Lobo en secreto, recibís un aviso y cazás con la manada desde la noche siguiente.", "Tu modelo no sabe que lo elegiste.", "Si no elegís a tiempo la primera noche, seguís en la aldea toda la partida."],
   team:'aldea',w:-3,
    desc:'La primera noche elegís un modelo a seguir. Mientras viva sos de la aldea; si muere, te convertís en Lobo.',
    night:{order:0.8,first:true,effect:'link',link:'mentor',call:'Niño salvaje',ask:'Elegí a tu modelo a seguir.',
      lines:['Un niño observa al pueblo desde las sombras.','Alguien busca a quién seguir esta noche.'],
      targets:(me,A)=>A.filter(x=>x.id!==me),chron:t=>`🐾 El Niño salvaje eligió como modelo a ${t}.`}},
  /* ----- Base ----- */
  aldeano:{n:'Aldeano',
    abbr:"A",how:"No tenés poderes nocturnos. Tu fuerza está en el debate y en tu voto.",
    cases:["Ganás con la aldea: cuando no queda ningún lobo ni ningún Asesino en serie con vida."],
   team:'aldea',w:1,base:true,
    desc:'No tenés poderes. Tu arma es tu voto.'}
};

/* ---------- Vínculos entre jugadores ----------
   Se guardan en secret/{id}/links/{tipo} = id del otro.
   mutual            los dos quedan vinculados entre sí (si no, solo quien eligió conoce al otro).
   showRole          cada uno ve el rol del otro.
   onPartnerDeath    'die' (muere con él) | {convert:'rol'} (cambia de rol cuando el otro muere).
   notice            lo que dice el narrador después de crear el vínculo (sin despertar a nadie).
   Los vinculados ven el vínculo en su carta recién al amanecer (secret/{id}/linksAt/{tipo} = noche en que se creó).
   deathText(n)      anuncio cuando muere por el vínculo.
   convertText       aviso privado cuando cambia de rol por el vínculo. */
export const LINKS={
  love:{n:'amante',mutual:true,showRole:true,onPartnerDeath:'die',
    notice:'Las flechas de Cupido ya encontraron su destino. Durante el día, revisen su carta: si fueron elegidos, ahí van a ver de quién están enamorados y qué rol tiene.',
    deathText:n=>`${n} murió de amor.`},
  mentor:{n:'modelo',mutual:false,showRole:false,onPartnerDeath:{convert:'lobo'}},
  target:{n:'objetivo',mutual:false,showRole:false,onPartnerDeath:{convert:'curtidor',except:['lynch']},
    convertText:'Tu objetivo murió antes de ser eliminado por votación. Ahora sos Curtidor: ganás si el pueblo vota en tu contra.'}
};
export const linkOf=(p,type)=>p&&p.links?p.links[type]:undefined;

/* ---------- Bandos y condiciones de victoria ----------
   Se revisan de menor a mayor prio; gana la primera que se cumple.
   Las condiciones propias de cada rol (campo win de la ficha) entran con su prio (por defecto 20). */
export const teamOf=p=>p.team||R[p.role]?.team;
export const WINS={
  /* Solo para amantes de bandos distintos: si son del mismo bando, ganan con su bando de la forma normal (y Cupido con la aldea). */
  amantes:{prio:10,n:'Los amantes',text:'Los amantes han ganado.',
    check:A=>A.length===2&&linkOf(A[0],'love')===A[1].id&&linkOf(A[1],'love')===A[0].id&&teamOf(A[0])!==teamOf(A[1])},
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
/* ¿Es válida la elección que mandó un jugador? La mesa la revisa antes de usarla, para que un celular modificado
   no pueda hacer trampa (atacar a un compañero de manada, usar una poción gastada, elegir a un muerto...).
   cfg: stepCfg del jugador.  t: lo que mandó.  me: su id.  A: vivos.  ctx: ctxOf del jugador.
   o.victim: víctima de los lobos (Bruja).  o.spent: pociones ya usadas (Bruja).
   'none' siempre vale: equivale a no hacer nada. */
export function validChoice(cfg,t,me,A,ctx={},o={}){
  if(!cfg)return false;
  if(t==='none')return true;
  if(cfg.options)return typeof t==='string'&&cfg.options.some(x=>x.id===t);
  const ok=new Set((cfg.targets?cfg.targets(me,A,ctx):[]).map(x=>x.id));
  const sp=o.spent||{};
  if(cfg.effect==='witch'){
    if(t==='heal')return !!o.victim&&!sp.heal;
    return typeof t==='string'&&!sp.kill&&ok.has(t);
  }
  if(cfg.effect==='bite')return t==='bite'&&!!o.victim;
  if(cfg.effect==='pyro'){
    if(t==='ignite')return (ctx.doused||[]).some(id=>A.some(x=>x.id===id));
    return typeof t==='string'&&ok.has(t);
  }
  if(cfg.pick===2){
    if(ok.size===1)return typeof t==='string'&&ok.has(t);
    const a=Array.isArray(t)?t:t&&typeof t==='object'?Object.values(t):null;
    return !!a&&a.length===2&&a[0]!==a[1]&&a.every(x=>typeof x==='string'&&ok.has(x));
  }
  return typeof t==='string'&&ok.has(t);
}
/* ¿Este rol actúa en este turno de la noche? */
export const actsIn=(role,step)=>!!stepCfg(role,step);

/* Turnos de la noche N, en orden. Se llama a un rol aunque su dueño esté muerto (para no delatar nada);
   por eso `present` incluye los roles de vivos y muertos. */
const SAFE_FIRST_SKIP=new Set(['kill','witch','bite']);
export function nightSteps(present,N,o={}){
  const seen=new Set(),out=[];
  Object.entries(R)
    .filter(([k,r])=>r.night&&present.has(k)&&(!r.night.first||N===1)&&!(o.safeFirst&&N===1&&SAFE_FIRST_SKIP.has(r.night.effect)))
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
    if(e.by==='lobo'&&s.bitten.has(t))return;
    if(R[s.roles[t]]?.immuneTo?.includes(e.by)){s.immune.push(t);return}
    if(s.shield.has(t)){s.saved.add(t);return}
    const g=s.guard[t];
    if(g&&(g in s.roles)&&!s.deadSet.has(g)){s.saved.add(t);s.guarded.push([t,g]);t=g;if(s.shield.has(t))return}
    const r=R[s.roles[t]],c=r?.onAttacked;
    if(c&&(!c.by||c.by.includes(e.by))){s.converted.push(t);s.roles[t]=c.convert;return}
    if((r?.lives||1)>1){const h=(s.hits[t]||0)+1;s.hits[t]=h;if(h<r.lives){s.resisted.push(t);return}}
    s.deadSet.add(t);s.dead.push({id:t,by:e.by});
  },
  bite:(e,s)=>{
    const t=e.t;if(!(t in s.roles)||s.deadSet.has(t))return;
    if(s.shield.has(t)){s.saved.add(t);return}
    const g=s.guard[t];
    if(g&&(g in s.roles)&&!s.deadSet.has(g)){s.saved.add(t);s.guarded.push([t,g]);return}
    if(R[s.roles[t]]?.immuneTo?.includes('lobo')){s.immune.push(t);return}
    s.bitten.add(t);s.converted.push(t);s.roles[t]='lobo';
  },
  inspect:()=>{},
  block:()=>{},
  silence:(e,s)=>{if(e.t in s.roles)s.silenced.add(e.t)},
  charm:(e,s)=>{(Array.isArray(e.t)?e.t:[e.t]).forEach(id=>{if(id in s.roles)s.charmed.add(id)})},
  douse:(e,s)=>{if(e.t in s.roles)s.doused.add(e.t)},
  ignite:(e,s)=>{s.ignited=true;(Array.isArray(e.t)?e.t:[e.t]).forEach(id=>H.kill({type:'kill',t:id,by:e.by,who:e.who},s))}
};
/* q: cola de la noche.  roles: {id: rol} de los vivos.  hits: ataques recibidos en noches anteriores (para lives).
   Devuelve roles finales, muertos [{id,by}], salvados, guardias que se sacrificaron, convertidos, intercambios, golpes resistidos, silenciados, encantados, rociados y el nuevo mapa de golpes. */
export function resolveNight(q,roles,hits={}){
  const s={roles:{...roles},shield:new Set(),bitten:new Set(),guard:{},guarded:[],deadSet:new Set(),dead:[],saved:new Set(),converted:[],swaps:[],hits:{...hits},resisted:[],immune:[],silenced:new Set(),charmed:new Set(),doused:new Set(),ignited:false};
  [...q].sort((a,b)=>(a.prio||0)-(b.prio||0)).forEach(e=>{if(H[e.type])H[e.type](e,s)});
  return {roles:s.roles,dead:s.dead,saved:[...s.saved],guarded:s.guarded,converted:s.converted,swaps:s.swaps,resisted:s.resisted,immune:s.immune,silenced:[...s.silenced].filter(id=>!s.deadSet.has(id)),charmed:[...s.charmed].filter(id=>!s.deadSet.has(id)),doused:[...s.doused].filter(id=>!s.deadSet.has(id)),ignited:s.ignited,hits:s.hits};
}

/* ---------- Muertes ---------- */
/* ¿Qué hace este jugador al morir por esta causa? (null si nada; por abandono no dispara) */
export function deathAction(p,cause){
  if(cause==='drop')return null;
  const d=R[p.role]?.onDeath;if(!d)return null;
  if(d.causes&&!d.causes.includes(cause))return null;
  return d.action;
}
/* Al morir deadId, ¿qué les pasa a sus vinculados? Devuelve [{id, type, action}] con action 'die' o {convert}. */
export function partnerEffects(ps,deadId,cause){
  const out=[];
  ps.filter(p=>p.alive&&p.id!==deadId&&p.links).forEach(p=>Object.entries(p.links).forEach(([type,o])=>{
    const act=LINKS[type]?.onPartnerDeath;
    if(o===deadId&&act&&!(act.except&&cause&&act.except.includes(cause)))out.push({id:p.id,type,action:act});
  }));
  return out;
}
/* Muertes en cadena: el orden de las muertes, los vínculos y los disparos, sin Firebase ni narrador (la mesa le pasa los efectos en io).
   ps: jugadores [{id, role, alive, links, ...}]; se copian, no se modifican.  list: muertes iniciales [{id, cause, ...}] (lo demás viaja tal cual a die).
   Primero se resuelven todas las muertes en cadena (amantes incluidos) y recién después dispara cada Cazador, en orden de muerte.
   io (todo opcional; puede devolver promesas):
     die(p, e)              murió p por la entrada e ({cause:'link', link:tipo} o {cause:'shot', by:id} para las de la cadena).
     convert(id, rol, tipo) un vínculo le cambió el rol a id.
     shoot(p)               turno de disparo de p: devuelve el id elegido o null.
   Devuelve {dead: ids en orden, shots: [{by, t}], converted: [{id, role, type}]}. */
export async function deathChain(ps,list,io={}){
  const pl=ps.map(p=>({...p})),by=id=>pl.find(p=>p.id===id);
  const q=[...list],H=[],out={dead:[],shots:[],converted:[]};
  while(q.length||H.length){
    if(!q.length){
      const w=winner(pl);
      if(w&&(R[w]?.win?.prio??20)<10)break;
      const h=H.shift();
      if(!pl.some(p=>p.alive))continue;
      let t=io.shoot?await io.shoot(h):null;
      if(t&&!by(t)?.alive)t=null;
      out.shots.push({by:h.id,t});
      if(t)q.push({id:t,cause:'shot',by:h.id});
      continue;
    }
    const e=q.shift(),p=by(e.id);
    if(!p||!p.alive)continue;
    p.alive=false;if(e.cause==='lynch')p.lynched=true;out.dead.push(p.id);
    if(io.die)await io.die(p,e);
    for(const fx of partnerEffects(pl,p.id,e.cause)){
      if(fx.action==='die')q.push({id:fx.id,cause:'link',link:fx.type});
      else if(fx.action&&fx.action.convert){
        const r=fx.action.convert;by(fx.id).role=r;out.converted.push({id:fx.id,role:r,type:fx.type});
        if(io.convert)await io.convert(fx.id,r,fx.type);
      }
    }
    const da=deathAction(p,e.cause);
    if(da==='shoot')H.push(p);
    else if(da==='frenzy'){if(!out.frenzy)out.frenzy=[];out.frenzy.push(p.id);if(io.frenzy)await io.frenzy(p)}
  }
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
/* sp: lista de roles especiales elegidos (puede repetir roles con max > 1).
   setupIssue devuelve el problema como código ({c, r, m}) para que la pantalla lo muestre en su idioma (setupText en i18n.js), o null. */
export function setupIssue(n,wolves,sp){
  if(n<5)return {c:'min'};
  if(wolves<1)return {c:'wolf'};
  const c=deckCount(sp),over=Object.keys(c).find(k=>c[k]>maxCopies(k));
  if(over)return {c:'max',r:over,m:maxCopies(over)};
  if(wolves+sp.length>n)return {c:'many'};
  const lw=wolves+sp.filter(k=>R[k]?.team==='lobos').length;
  if(lw*2>=n)return {c:'half'};
  return null;
}
/* Mazo completo para n jugadores, sin mezclar: los lobos, los especiales y aldeanos en los lugares que sobran. */
export const fullDeck=(n,wolves,sp)=>[...Array(wolves).fill('lobo'),...sp,...Array(Math.max(0,n-wolves-sp.length)).fill('aldeano')];
/* Mínimo de jugadores para jugar un mazo: 5, uno por carta y que el bando de los lobos sea menos de la mitad. */
export function minPlayers(wolves,sp){
  const lw=wolves+sp.filter(k=>R[k]?.team==='lobos').length;
  return Math.max(5,wolves+sp.length,lw*2+1);
}
export function buildDeck(n,wolves,sp,rnd=Math.random){
  const d=fullDeck(n,wolves,sp);
  for(let i=d.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[d[i],d[j]]=[d[j],d[i]]}
  return d;
}
/* Balance de un mazo: suma de pesos. Cerca de 0 es parejo; positivo favorece a la aldea, negativo a los lobos. */
export const weight=k=>R[k]?.w??0;
export const balance=deck=>deck.reduce((s,k)=>s+weight(k),0);
/* Lectura del balance para mostrarlo en el lobby: 'lobos2' | 'lobos1' | 'par' | 'aldea1' | 'aldea2' (2 = mucha ventaja, 1 = leve). */
export const balanceLevel=b=>b<=-8?'lobos2':b<=-4?'lobos1':b<4?'par':b<8?'aldea1':'aldea2';
/* Conteo de roles en juego, para mostrarlo a todos sin decir quién tiene cada uno. */
export const deckCount=deck=>deck.reduce((c,r)=>(c[r]=(c[r]||0)+1,c),{});
/* Codifica y decodifica un mazo para compartirlo por enlace (?mazo=2.vidente,doctor,mason:2~Nombre). */
export function encodeDeck(wolves,roles,name=''){
  const w=Math.min(20,Math.max(1,Math.floor(+wolves||1)));
  const r=specials().map(k=>{const n=Math.min(maxCopies(k),Math.max(0,Math.floor(+(roles||{})[k]||0)));return n?(n>1?`${k}:${n}`:k):''}).filter(Boolean).join(',');
  const nm=String(name||'').trim().slice(0,30);
  return `${w}.${r}${nm?`~${nm}`:''}`;
}
export function parseDeck(raw){
  if(typeof raw!=='string'||!raw.trim())return null;
  const ti=raw.indexOf('~');
  const head=ti>=0?raw.slice(0,ti):raw,name=ti>=0?raw.slice(ti+1).trim().slice(0,30):'';
  const dot=head.indexOf('.');
  if(dot<1)return null;
  const w=Number(head.slice(0,dot));
  if(!Number.isInteger(w)||w<1||w>20)return null;
  const roles={},sp=new Set(specials()),rest=head.slice(dot+1);
  if(rest){
    for(const part of rest.split(',')){
      if(!part)continue;
      const [k,c]=part.split(':');
      if(!sp.has(k))continue;
      const n=c===undefined?1:Number(c);
      if(Number.isInteger(n)&&n>0)roles[k]=Math.min(maxCopies(k),n);
    }
  }
  return {wolves:w,roles,name};
}
