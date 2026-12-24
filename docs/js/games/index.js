export const GAMES = [
  { id: 'tictactoe', name: 'Tres en raya', icon: '⭕', min: 2, max: 8, blurb: 'El clásico, por equipos, al mejor de 3' },
  { id: 'connect4', name: 'Cuatro en línea', icon: '🔴', min: 2, max: 8, blurb: 'Deja caer fichas y junta cuatro' },
  { id: 'chess', name: 'Ajedrez', icon: '♞', min: 2, max: 8, blurb: 'Por equipos, moviendo por turnos', mood: 'calm' },
  { id: 'conquest', name: 'Conquista', icon: '🗺️', min: 2, max: 4, blurb: 'Estrategia: refuerza, ataca y domina la isla' },
  { id: 'poker', name: 'Póker', icon: '🃏', min: 2, max: 8, blurb: 'Texas Hold’em con fichas de mentira', mood: 'calm' },
  { id: 'werewolf', name: 'Noche de lobos', icon: '🐺', min: 5, max: 8, blurb: '¿Quién es el lobo del pueblo?', mood: 'calm' },
  { id: 'drawing', name: 'Garabatos', icon: '🎨', min: 2, max: 8, blurb: 'Uno dibuja, los demás adivinan' },
  { id: 'whoismost', name: '¿Quién de nosotros?', icon: '🫵', min: 3, max: 8, blurb: '¿Cuánto os conocéis?' },
  { id: 'trivia', name: 'Trampillas', icon: '❓', min: 1, max: 8, blurb: 'Trivial: si fallas, al vacío' },
  { id: 'bowling', name: 'Bolos', icon: '🎳', min: 1, max: 8, blurb: 'Haz el gesto de lanzar con el móvil' },
  { id: 'tennis', name: 'Tenis', icon: '🎾', min: 2, max: 4, blurb: 'Tu móvil es la raqueta' },
  { id: 'pingpong', name: 'Ping pong', icon: '🏓', min: 2, max: 4, blurb: 'Rápido y con efecto' },
  { id: 'archery', name: 'Tiro con arco', icon: '🏹', min: 1, max: 8, blurb: 'Apunta, controla el viento y suelta' },
  { id: 'cooking', name: 'Cocina loca', icon: '🍳', min: 1, max: 4, blurb: 'Cocinad en equipo antes de que se vayan los clientes' },
  { id: 'football', name: 'Balón gigante', icon: '⚽', min: 2, max: 8, blurb: 'Fútbol con una pelota enorme' },
  { id: 'creatures', name: 'Bichos', icon: '🐲', min: 2, max: 4, blurb: 'Combates de criaturas por turnos' },
];
export const loadGame = async id => (await import(`./${id}.js`)).default;
