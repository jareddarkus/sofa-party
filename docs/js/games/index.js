export const GAMES = [
  { id: 'tictactoe', name: 'Tres en raya', icon: '⭕', min: 2, max: 8, blurb: 'El clásico, por equipos, al mejor de 3', how: 'Dos equipos se turnan. Tres en línea gana el punto; el primero en 2 gana.' },
  { id: 'connect4', name: 'Cuatro en línea', icon: '🔴', min: 2, max: 8, blurb: 'Deja caer fichas y junta cuatro', how: 'En tu turno elige columna en el móvil. Cuatro seguidas, en cualquier dirección, ganan.' },
  { id: 'chess', name: 'Ajedrez', icon: '♞', min: 2, max: 8, blurb: 'Por equipos, moviendo por turnos', mood: 'calm', how: 'Los del equipo se turnan. Toca tu pieza en el móvil y luego la casilla marcada.' },
  { id: 'conquest', name: 'Conquista', icon: '🗺️', min: 2, max: 4, blurb: 'Estrategia: refuerza, ataca y domina la isla', how: 'Coloca tus tropas y ataca hexágonos vecinos con dados. Tras 8 rondas gana quien tenga más isla.' },
  { id: 'poker', name: 'Póker', icon: '🃏', min: 2, max: 8, blurb: 'Texas Hold’em con fichas de mentira', mood: 'calm', how: 'Tus cartas solo se ven en tu móvil. 10 manos: gana quien acabe con más fichas.' },
  { id: 'werewolf', name: 'Noche de lobos', icon: '🐺', min: 5, max: 8, blurb: '¿Quién es el lobo del pueblo?', mood: 'calm', how: 'Cada uno tiene un papel secreto en su móvil. De noche actúan; de día, hablad y votad.' },
  { id: 'impostor', name: 'El impostor', icon: '🕵️', min: 3, max: 8, blurb: 'Todos saben la palabra menos uno', how: 'Todos ven la palabra secreta menos el impostor. Una pista cada uno y a votar.' },
  { id: 'drawing', name: 'Garabatos', icon: '🎨', min: 2, max: 8, blurb: 'Uno dibuja, los demás adivinan', how: 'Uno dibuja en su móvil y los demás escriben qué es. Cuanto antes, más puntos.' },
  { id: 'whoismost', name: '¿Quién de nosotros?', icon: '🫵', min: 3, max: 8, blurb: '¿Cuánto os conocéis?', how: 'Votad quién encaja mejor y adivinad qué elegiría cada uno.' },
  { id: 'trivia', name: 'Trampillas', icon: '❓', min: 1, max: 8, blurb: 'Trivial: si fallas, al vacío', how: 'Responde en el móvil: tu personaje va a esa trampilla. Tres fallos y adiós.' },
  { id: 'bowling', name: 'Bolos', icon: '🎳', min: 1, max: 8, blurb: 'Haz el gesto de lanzar con el móvil', how: 'Mantén el dedo, haz el gesto de lanzar y suelta. También puedes deslizar hacia arriba.' },
  { id: 'tennis', name: 'Tenis', icon: '🎾', min: 2, max: 4, blurb: 'Tu móvil es la raqueta', how: 'Haz un swing con el móvil cuando la bola llegue a ti. También vale deslizar el dedo.' },
  { id: 'pingpong', name: 'Ping pong', icon: '🏓', min: 2, max: 4, blurb: 'Rápido y con efecto', how: 'Golpea cuando la bola llegue a ti. A un lado o a otro según muevas el móvil.' },
  { id: 'archery', name: 'Tiro con arco', icon: '🏹', min: 1, max: 8, blurb: 'Apunta, controla el viento y suelta', how: 'Arrastra para apuntar, aguanta para tensar y suelta. ¡Cuidado con el viento!' },
  { id: 'cooking', name: 'Cocina loca', icon: '🍳', min: 1, max: 4, blurb: 'Cocinad en equipo antes de que se vayan los clientes', how: 'Coge ingredientes, córtalos o cocínalos, ponlos en un plato y sírvelos en la campana verde.' },
  { id: 'football', name: 'Balón gigante', icon: '⚽', min: 2, max: 8, blurb: 'Fútbol con una pelota enorme', how: 'Mueve con la palanca y usa Placaje para pegar fuerte. El primero en 5 goles gana.' },
  { id: 'planes', name: 'Avionetas', icon: '✈️', min: 1, max: 8, blurb: 'Vuela por los aros alrededor de la isla', how: 'Mueve la avioneta con la palanca, pasa por los aros y usa el turbo. Gana quien tenga más puntos.' },
  { id: 'karts', name: 'Karts', icon: '🏎️', min: 1, max: 8, blurb: 'Carreras con derrapes, saltos y sorpresas', how: 'Gira con la palanca, derrapa para ganar turbo, salta y usa los objetos de las cajas. Tres vueltas.' },
  { id: 'sumo', name: 'Guantazos', icon: '🥊', min: 2, max: 8, blurb: 'Tira a los demás al agua', how: 'Muévete por el ring y empuja con el guante. El último en pie gana la ronda.' },
  { id: 'volleyball', name: 'Voleibol', icon: '🏐', min: 4, max: 4, blurb: 'Dos contra dos en la playa', how: 'Arriba para sacar, recibir y colocar. Abajo para rematar. Sube el móvil para bloquear. Golpea cuando el aro se cierre.' },
  { id: 'swords', name: 'Espadas', icon: '⚔️', min: 2, max: 8, blurb: 'Tu móvil es la espada', how: 'Corta moviendo el móvil. Cruza tu espada contra su golpe para pararlo. Empújale hasta el agua.' },
  { id: 'creatures', name: 'Bichos', icon: '🐲', min: 2, max: 4, blurb: 'Combates de criaturas por turnos', how: 'Elige tu bicho. Cada tipo es fuerte contra otros. ¡Sé el último en pie!' },
];
// the menu shows the games in these groups
export const GROUPS = [
  ['🎉 Fiesta y palabras', ['impostor', 'werewolf', 'drawing', 'whoismost', 'trivia']],
  ['🏅 Deportes', ['karts', 'bowling', 'tennis', 'pingpong', 'archery', 'football', 'planes', 'sumo', 'swords', 'volleyball']],
  ['♟️ Tablero y cartas', ['tictactoe', 'connect4', 'chess', 'conquest', 'poker']],
  ['🤝 Aventuras', ['cooking', 'creatures']],
];
export const loadGame = async id => (await import(`./${id}.js`)).default;
