// The storyteller of the werewolf night. It remembers who died, who voted whom and who was wrong,
// and only ever talks about what the whole table already knows: it can never give a secret away.
// Every line is an optional opening, one of many sentences and an optional ending.

const ES = {
  open: {
    dark: ['Shhh…', 'Escuchad.', 'Atención.', 'Ojos cerrados.', 'Silencio en la plaza.', 'Otra vez la misma historia.', 'Se apagan las velas.', 'Que nadie se mueva.'],
    day: ['A ver, a ver.', 'Atención, pueblo.', 'Os cuento.', 'He estado tomando notas.', 'Según mis cálculos,', 'No quiero meter cizaña, pero', 'Dato curioso:', 'Permitidme un apunte.', 'Yo solo digo lo que veo.', 'Un momento.'],
  },
  close: {
    dark: ['Dulces sueños.', 'O no.', 'Yo no miraría.', 'Qué nervios.', 'Mañana lo sabréis.', 'No hagáis ruido.'],
    day: ['Ahí lo dejo.', 'Pensadlo.', 'Yo me callo.', 'Sacad vuestras conclusiones.', 'Interesante, muy interesante.', 'Y hasta aquí puedo leer.', 'No me miréis a mí.', 'Esto se pone bueno.'],
  },
  intro: ['Bienvenidos a la aldea. {n} vecinos, {w} con colmillos. Mirad vuestra carta sin poner caras.', 'Buenas noches. Sois {n} y no todos sois quien decís: aquí hay lobos, exactamente {w}. Mirad el móvil.', 'Soy vuestro narrador y lo voy a recordar todo. {n} jugadores, lobos entre vosotros: {w}. Mirad vuestra carta.', 'Esta aldea dormía en paz, hasta hoy. {n} vecinos y {w} de ellos aúllan. Descubrid quiénes sois.'],
  night1: ['Cae la primera noche sobre la aldea y algo se relame en la oscuridad.', 'Primera noche. Los lobos abren los ojos y eligen menú.', 'La aldea se duerme confiada. Qué error.', 'La luna sale llena. Alguien tiene hambre.'],
  night: ['Noche {n}. Quedáis {alive}, de momento.', 'Vuelve la noche, la número {n}. Los lobos tienen apetito.', 'Noche {n}: {alive} camas ocupadas. Mañana, ya veremos.', 'La aldea se duerme otra vez. Van {n} noches y sigue oliendo a lobo.', 'Cae la noche {n}. {name}, yo dejaría la puerta bien cerrada.', 'Noche {n}. He visto una sombra cerca de la casa de {name}. O me lo parece.'],
  seer: ['La bola de cristal se enciende.', 'Alguien quiere saber la verdad sobre un vecino.', 'Hay ojos que ven en la oscuridad.', 'La vidente, si aún queda, hace su pregunta.'],
  witch: ['El caldero empieza a hervir.', 'La bruja, si aún queda, decide qué frasco abrir.', 'Huele a poción en la aldea.', 'Dos frascos, una decisión.'],
  safe: ['¡Amanece y estáis todos! Alguien tiene mucha suerte, o muy buena amiga con caldero.', 'Sale el sol y no falta nadie. Los lobos se han ido a la cama sin cenar.', 'Nadie ha muerto esta noche. No os acostumbréis.', 'Buenos días, los {alive}. Sí, todos. Yo tampoco me lo explico.'],
  dead: ['Amanece, y {a} no baja a desayunar. Era {role}.', 'Mala mañana: {a} no ha sobrevivido. Era {role}.', 'El gallo canta, pero {a} ya no lo oye. Era {role}.', 'Han encontrado las zapatillas de {a}, y nada más. Era {role}.', 'La noche se ha cobrado a {a}, que resultó ser {role}.'],
  two: ['Noche terrible: caen {a} y {b}.', 'Doble funeral en la aldea: {a} y {b}.', 'Alguien ha tenido una noche muy ocupada. Adiós a {a} y a {b}.'],
  debate: ['Empieza el día {day}. Quedáis {alive}. Hablad, acusad, mentid con arte.', 'Hora de hablar. El que calla mucho, por algo será. O no.', 'Debate abierto. Escuchad bien quién cambia de historia.', 'Tenéis la palabra. Yo tengo memoria, así que cuidado con lo que decís.', 'A debatir. Alguien en este círculo está actuando.'],
  suspect: ['Ayer {a} recibió {k} votos y sigue aquí. ¿Alguien ha cambiado de opinión?', '{a} se salvó por poco la última vez: {k} votos.', 'Recordatorio: {k} de vosotros señalasteis a {a} en la última votación.'],
  wrong: ['{a} votó contra {b}, que era inocente. ¿Error, o puntería de lobo?', 'Os recuerdo que {a} ayudó a echar a {b}. Y {b} no tenía colmillos.', '{a} tiene que explicar ese voto contra {b}.'],
  sharp: ['{a} acertó votando a un lobo. Quizá convenga escuchar.', 'El olfato de {a} ya cazó a un lobo una vez.', 'Ojo: {a} votó bien cuando tocaba. Los lobos también se habrán fijado.'],
  pair: ['{a} y {b} han votado lo mismo dos veces. ¿Casualidad?', 'Qué bien se entienden {a} y {b} en las votaciones.', 'Voten lo que voten, {a} y {b} van de la mano.'],
  mutual: ['{a} y {b} se votaron mutuamente. Aquí hay salseo.', 'Guerra abierta entre {a} y {b}.'],
  untouched: ['Nadie ha votado nunca a {a}. Qué discreción tan conveniente.', 'De {a} nadie dice nada. Qué comodidad.', '¿Os habéis olvidado de {a}? Porque los votos, sí.'],
  abstain: ['{a} se abstuvo en la última votación. ¿Prudencia o disimulo?', '{a} prefirió no señalar a nadie. Tomo nota.'],
  danger: ['Aviso serio: si hoy echáis a un inocente, los lobos pueden ganar esta misma noche.', 'No hay margen. Un fallo hoy y la aldea es suya.', 'Es ahora o nunca, aldea.'],
  left: ['Por lo que ha salido a la luz, lobos sueltos: {w}.', 'Haced cuentas: quedáis {alive} y los lobos son {w}.'],
  chatter: ['{a}, te veo con cara de querer decir algo.', 'Me gustaría escuchar la coartada de {a}.', '{a}, ¿qué hacías anoche? Es para un amigo.', 'Preguntadle a {a} de quién sospecha. La respuesta suele ser reveladora.', '{a} y {b}, decid un nombre. Sin pensarlo.'],
  vote: ['Se acabó la charla. Señalad.', 'Hora de votar. Que no os tiemble el dedo.', 'A las urnas, o a la hoguera.', 'Cada voto queda en mi memoria.'],
  outWolf: ['¡{a} era un lobo! La aldea respira.', '¡Premio! Debajo de la piel de {a} había pelo, mucho pelo.', '{a} aúlla su despedida. Bien cazado.', 'Sabía yo que {a} olía a perro mojado.'],
  outGood: ['{a} era {role}. Vaya metida de pata.', 'Enhorabuena: habéis echado a {a}, que era {role}. Los lobos aplauden.', '{a} era {role} y os lo estaba diciendo.', 'Ups. {a} era {role}.'],
  unanimous: ['Y por unanimidad. Qué poco cariño.', 'Ni un voto en contra. Impresionante.'],
  close_: ['Por un solo voto. Eso ha dolido.', 'Un voto de diferencia. Un solo voto.'],
  tie: ['Empate. Nadie se va, y alguien sonríe por dentro.', 'No os ponéis de acuerdo. A los lobos les encanta.', 'Empate en la plaza. La noche decidirá por vosotros.'],
  wolves: ['Los lobos se quedan con la aldea. {names} os engañaron como quisieron.', 'Fin. Aúllan {names}. Qué bien han mentido.'],
  village: ['¡La aldea está a salvo! Caen los lobos: {names}.', 'Victoria del pueblo. {names}, se os vio el plumero. Bueno, la cola.'],
  mvp: ['Mención especial para {a}, con la mejor puntería.', 'Y un aplauso para {a}: nadie olfateó lobos como tú.'],
  role: { wolf: 'un lobo', seer: 'quien tenía la bola de cristal', witch: 'quien guardaba las pociones', villager: 'gente de bien, sin más secretos' },
};

const EN = {
  open: {
    dark: ['Shhh…', 'Listen.', 'Careful now.', 'Eyes shut.', 'Silence in the square.', 'Here we go again.', 'The candles go out.', 'Nobody move.'],
    day: ['Well, well.', 'Hear ye, village.', 'Let me tell you.', 'I have been taking notes.', 'By my count,', 'Not to stir the pot, but', 'Fun fact:', 'If I may.', 'I only say what I see.', 'One moment.'],
  },
  close: {
    dark: ['Sweet dreams.', 'Or not.', 'I would not look.', 'So tense.', 'You will know by morning.', 'Keep very quiet.'],
    day: ['Just saying.', 'Think about it.', 'I will shut up now.', 'Draw your own conclusions.', 'Interesting. Very interesting.', 'That is all I can say.', 'Do not look at me.', 'This is getting good.'],
  },
  intro: ['Welcome to the village. {n} neighbours, {w} with fangs. Check your card with a straight face.', 'Good evening. There are {n} of you and not all are who they claim: wolves here, exactly {w}. Look at your phone.', 'I am your narrator and I will remember everything. {n} players, wolves among you: {w}. Check your card.', 'This village slept in peace, until today. {n} neighbours and {w} of them howl. Find out who you are.'],
  night1: ['The first night falls and something licks its lips in the dark.', 'First night. The wolves open their eyes and read the menu.', 'The village goes to sleep feeling safe. Big mistake.', 'The moon is full. Somebody is hungry.'],
  night: ['Night {n}. {alive} of you left, for now.', 'Night returns, number {n}. The wolves are peckish.', 'Night {n}: {alive} beds taken. Tomorrow, we shall see.', 'The village sleeps again. {n} nights and it still smells of wolf.', 'Night {n} falls. {name}, I would lock that door.', 'Night {n}. I saw a shadow near the house of {name}. Or so I think.'],
  seer: ['The crystal ball lights up.', 'Somebody wants the truth about a neighbour.', 'Some eyes can see in the dark.', 'The seer, if there still is one, asks a question.'],
  witch: ['The cauldron begins to boil.', 'The witch, if there still is one, picks a bottle.', 'Something is brewing in the village.', 'Two bottles, one decision.'],
  safe: ['Morning, and you are all here! Someone is very lucky, or has a friend with a cauldron.', 'The sun rises and nobody is missing. The wolves went to bed hungry.', 'Nobody died tonight. Do not get used to it.', 'Good morning, all {alive} of you. Yes, all. I cannot explain it either.'],
  dead: ['Morning comes, and {a} does not come down for breakfast. It was {role}.', 'Bad morning: {a} did not make it. It was {role}.', 'The rooster crows, but {a} cannot hear it. It was {role}.', 'They found the slippers of {a}, and nothing else. It was {role}.', 'The night has taken {a}, who turned out to be {role}.'],
  two: ['A terrible night: {a} and {b} are gone.', 'A double funeral: {a} and {b}.', 'Somebody had a very busy night. Goodbye {a} and {b}.'],
  debate: ['Day {day} begins. {alive} of you left. Talk, accuse, lie with style.', 'Time to talk. The quiet ones are up to something. Or not.', 'The floor is open. Listen for whoever changes their story.', 'Speak up. I have a memory, so mind what you say.', 'Debate. Somebody in this circle is acting.'],
  suspect: ['Yesterday {a} got {k} votes and is still here. Has anyone changed their mind?', '{a} only just survived last time: {k} votes.', 'A reminder: {k} of you pointed at {a} in the last vote.'],
  wrong: ['{a} voted against {b}, who was innocent. A mistake, or a wolf with good aim?', 'Remember that {a} helped throw out {b}. And {b} had no fangs.', '{a} has to explain that vote against {b}.'],
  sharp: ['{a} voted for a real wolf. Maybe listen.', 'The nose of {a} has caught a wolf before.', 'Note: {a} voted well when it mattered. The wolves will have noticed too.'],
  pair: ['{a} and {b} have voted the same way twice. A coincidence?', 'How well {a} and {b} get along at vote time.', 'Whatever the vote, {a} and {b} go hand in hand.'],
  mutual: ['{a} and {b} voted for each other. Drama.', 'Open war between {a} and {b}.'],
  untouched: ['Nobody has ever voted for {a}. How very convenient.', '{a} goes unnoticed around here. Too unnoticed.', 'Have you forgotten {a}? The ballot box has.'],
  abstain: ['{a} sat out the last vote. Caution, or cover?', '{a} preferred not to point at anyone. Noted.'],
  danger: ['A serious warning: throw out an innocent today and the wolves may win tonight.', 'No margin left. One mistake and the village is theirs.', 'Now or never, village.'],
  left: ['From what has come to light, wolves still loose: {w}.', 'Do the maths: {alive} of you left and the wolves number {w}.'],
  chatter: ['{a}, you look like you want to say something.', 'I would love to hear the alibi of {a}.', '{a}, what were you doing last night? Asking for a friend.', 'Ask {a} who looks suspicious. The answer tends to be revealing.', '{a} and {b}, say a name. No thinking.'],
  vote: ['Enough talk. Point.', 'Time to vote. Keep that finger steady.', 'To the ballot, or to the bonfire.', 'I will remember every vote.'],
  outWolf: ['{a} was a wolf! The village breathes.', 'Jackpot! Under the skin of {a} there was fur, lots of fur.', '{a} howls goodbye. Well hunted.', 'I knew {a} smelled of wet dog.'],
  outGood: ['{a} was {role}. What a blunder.', 'Congratulations: you threw out {a}, who was {role}. The wolves applaud.', '{a} was {role} and kept telling you.', 'Oops. {a} was {role}.'],
  unanimous: ['And unanimously. Not very popular.', 'Not one vote against it. Impressive.'],
  close_: ['By a single vote. That stung.', 'One vote in it. Just one.'],
  tie: ['A tie. Nobody leaves, and somebody smiles inside.', 'You cannot agree. The wolves love that.', 'A tie in the square. The night will decide for you.'],
  wolves: ['The wolves take the village. {names} fooled you all.', 'The end. {names} are howling. What splendid liars.'],
  village: ['The village is safe! The wolves fall: {names}.', 'The village wins. {names}, your tails were showing.'],
  mvp: ['A special mention for {a}, with the best aim.', 'And applause for {a}: nobody sniffed out wolves like that.'],
  role: { wolf: 'a wolf', seer: 'the one with the crystal ball', witch: 'the one keeping the potions', villager: 'an honest villager, nothing more' },
};

export function createNarrator(rng, spanish) {
  const L = spanish ? ES : EN, used = {}, history = [], pick = list => list[Math.floor(rng() * list.length)];
  const and = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${spanish ? 'y' : 'and'} ${names.at(-1)}`;

  function line(key, words = {}, mood = 'day') {
    // never the same sentence twice until all of them have had a turn
    const seen = used[key] ??= new Set();
    if (seen.size >= L[key].length) seen.clear();
    const free = L[key].map((_, i) => i).filter(i => !seen.has(i)), i = pick(free);
    seen.add(i);
    let text = L[key][i].replace(/\{(\w+)\}/g, (_, k) => k === 'role' ? L.role[words.role] : words[k] ?? '');
    if (rng() < .25) {
      const open = pick(L.open[mood]);
      text = `${open} ${open.endsWith(',') || open.endsWith(' but') || open.endsWith(' pero') ? text[0].toLowerCase() + text.slice(1) : text}`;
      // a name keeps its capital even after a comma
      if (words.a && L[key][i].startsWith('{a}')) text = text.replace(words.a[0].toLowerCase() + words.a.slice(1), words.a);
    }
    if (rng() < .25) text += ` ${pick(L.close[mood])}`;
    return text;
  }

  // one thing worth pointing out about what has happened so far
  const told = new Set();
  function remark({ alive, wolves, day }) {
    const living = new Set(alive.map(f => f.id)), name = id => history.flatMap(h => h.people).find(p => p.id === id)?.name ?? alive.find(p => p.id === id)?.name;
    const facts = [], add = (key, tag, words, weight = 1) => { if (!told.has(`${day}:${key}:${tag}`)) facts.push({ key, tag, words, weight }); };
    const last = history.at(-1);
    if (alive.length - wolves - 2 <= wolves) add('danger', '', {}, 5);
    if (day > 1) add('left', '', { w: wolves, alive: alive.length });
    if (last) for (const f of alive) {
      const got = Object.values(last.votes).filter(t => t === f.id).length;
      if (got >= 2) add('suspect', f.id, { a: f.name, k: got }, 4);
      if (last.votes[f.id] === '-') add('abstain', f.id, { a: f.name }, 2);
      const other = last.votes[f.id];
      if (living.has(other) && last.votes[other] === f.id && f.id < other) add('mutual', f.id, { a: f.name, b: name(other) }, 3);
    }
    for (const h of history) if (h.out) for (const [voter, target] of Object.entries(h.votes)) if (target === h.out && living.has(voter))
      add(h.wolf ? 'sharp' : 'wrong', voter + h.out, { a: name(voter), b: name(h.out) }, h.wolf ? 2 : 3);
    if (history.length >= 2) {
      for (const f of alive) {
        if (!history.some(h => Object.values(h.votes).includes(f.id))) add('untouched', f.id, { a: f.name }, 2);
        for (const g of alive) if (f.id < g.id && history.filter(h => h.votes[f.id] && h.votes[f.id] !== '-' && h.votes[f.id] === h.votes[g.id]).length >= 2) add('pair', f.id + g.id, { a: f.name, b: g.name }, 3);
      }
    }
    if (!facts.length || rng() < .2) {
      const a = pick(alive), b = pick(alive.filter(f => f !== a));
      return line('chatter', { a: a.name, b: b?.name });
    }
    let roll = rng() * facts.reduce((n, f) => n + f.weight, 0);
    const fact = facts.find(f => (roll -= f.weight) <= 0) ?? facts[0];
    told.add(`${day}:${fact.key}:${fact.tag}`);
    return line(fact.key, fact.words);
  }

  return {
    line, remark, and,
    // the votes of one day, for later: who voted whom, who left and whether it was a wolf
    remember(votes, out, wolf, people) { history.push({ votes: { ...votes }, out, wolf, people }); },
    // whoever voted for wolves most often
    bestNose(folk) {
      const score = f => history.filter(h => folk.find(o => o.id === h.votes[f.id])?.role === 'wolf').length;
      const best = folk.filter(f => f.role !== 'wolf').sort((a, b) => score(b) - score(a))[0];
      return best && score(best) ? best.p.name : null;
    },
  };
}
